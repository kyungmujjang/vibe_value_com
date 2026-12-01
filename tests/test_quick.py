"""무료 빠른 점검 테스트. 인터넷 없이 돈다."""
import io
import time
import zipfile

import pytest

from fastapi.testclient import TestClient

from scanner import api, quick
from scanner.code_input import from_pasted
from scanner.http import Response
from scanner.result import CheckResult, Status

SITE = "https://demo.example/"
KEY = "sk-" + "proj-" + "VIBEFAKE" + "x" * 30
HTML = ('<html><head><title>메모장</title><meta name="viewport" content="width=device-width">'
        '<script src="/a.js"></script></head></html>')


def fake_net(js=f'const k="{KEY}";', slow=0.0):
    def fetch(u):
        time.sleep(slow)
        return HTML if u == SITE else js

    def request(u):
        time.sleep(slow)
        return Response(u, 200 if u.startswith("https") else 301, {"location": SITE, "strict-transport-security": "max-age=31536000"}, HTML)
    return fetch, request


def test_url_quick_finds_key_and_only_quick_items():
    fetch, request = fake_net()
    res = quick.url_results(SITE, fetch=fetch, request=request)
    assert sorted(r.item_id for r in res) == list(quick.QUICK_URL_ITEMS)
    card = quick.summarize(res, "quick_url")
    assert [a["id"] for a in card["alarms"]] == [1] and card["alarms"][0]["reissue"]
    assert KEY not in str(card)  # 가린 값도 안 내보냄 (2026-11-29: 세부는 유료)
    assert not card["clear"] and "score" not in card  # 총점 없음 (2026-11-29)
    # 주소 평가의 키 노출 = "노출 방지" 묶음 F (2026-11-30, 옛 "비밀값 관리" F 한 줄을 대체)
    res2, extra = quick._url_all(SITE, fetch=fetch, request=request)
    card2 = quick.summarize(res2, "quick_url", extra=extra)
    g = {x["key"]: x for x in card2["grades"]}
    assert g["exposure"]["grade"] == "F" and "AI·개발 키" in g["exposure"]["why"] and KEY not in str(card2)
    assert card2["grades"][0]["grade"] == "F"


def test_details_are_hidden_except_keys():
    res = [CheckResult(15, Status.FAIL, ["X-Frame-Options 없음"]), CheckResult(1, Status.PASS, [])]
    card = quick.summarize(res, "quick_url")
    assert "X-Frame-Options" not in str(card) and card["alarms"] == []


def R(i, s):
    return CheckResult(i, s, [])


def test_url_card_has_web_grade_and_policy(monkeypatch):
    fetch, request = fake_net(js="const a=1;")
    res, extra = quick._url_all(SITE, fetch=fetch, request=request)
    card = quick.summarize(res, "quick_url", extra=extra)
    g = {x["key"]: x for x in card["grades"]}
    assert g["web"]["grade"] == "B"           # https + 넘김 + HSTS 1년이지만 헤더 없음
    assert "policy" not in g  # 처리방침은 무료 성적표에서 뺌 (2026-12-01)
    assert card["clear"] and card["alarms"] == []


def test_code_card_groups():
    code = from_pasted([("app.py", "import os, openai\nk=os.environ['K']\nopenai.chat.completions.create(model='x')\n")])
    card = quick.summarize(quick.code_results(code), "quick_code", code=code)
    keys = [g["key"] for g in card["grades"]]
    assert "secrets" in keys and "stability" in keys
    assert all(set(g) == {"key", "name", "grade", "why"} for g in card["grades"])


def test_grade_why_lists_only_missing_cell_names():
    from scanner import grades
    g = grades.web_basic({"https": True, "redirect": False, "hsts_age": 31536000, "frame": True, "nosniff": True, "csp": True})
    assert g.grade == "C" and grades.why(g) == "http 넘김 빠짐"
    a = grades.web_basic({"https": True, "redirect": True, "hsts_age": 31536000, "frame": True, "nosniff": False})
    assert a.grade == "A" and grades.why(a) == "S까지 nosniff · CSP·preload"
    s = grades.web_basic({"https": True, "redirect": True, "hsts_age": 31536000, "frame": True, "nosniff": True, "csp": True})
    assert s.grade == "S" and grades.why(s) == ""
    f = grades.web_basic({"https": False})
    assert f.grade == "F" and grades.why(f) == "https 없음"


def test_policy_effective_date_variants():
    from scanner.grades import POLICY_CELLS
    p = POLICY_CELLS["시행일"]
    for t in ("2026년 11월 28일 : 처음 시행", "최종 수정일 2025.02.03", "개정일 2025-02-03", "2025. 3. 1. 시행", "Last updated: March 1"):
        assert p.search(t), t
    for t in ("시행일은 오픈 전에 정해요", "수정할 수 있습니다 2025년"):
        assert not p.search(t), t


def test_deadline_turns_slow_items_into_unknown_not_pass():
    fetch, request = fake_net(slow=0.4)
    t = time.monotonic()
    res = {r.item_id: r for r in quick.url_results(SITE, deadline=0.6, fetch=fetch, request=request)}
    assert time.monotonic() - t < 3
    # 첫 화면(0.4초)은 받았지만 JS는 마감에 걸림 → 키는 "없음"이 아니라 확인 불가
    for i in (1, 2, 3):
        assert res[i].status is Status.UNKNOWN, (i, res[i])


def test_code_quick_items_and_no_network(monkeypatch):
    import scanner.checks.check_12_packages as c12
    monkeypatch.setattr(c12, "check", lambda *a, **k: (_ for _ in ()).throw(AssertionError("12번은 빠른 점검에서 안 부름")))
    code = from_pasted([("app.py", f'KEY = "{KEY}"\nimport requests\n')])
    res = quick.code_results(code)
    assert {r.item_id for r in res} <= set(quick.QUICK_CODE_ITEMS)
    card = quick.summarize(res, "quick_code", code=code)
    assert card["alarms"][0]["id"] == 1 and card["alarms"][0]["reissue"] and KEY[:10] not in str(card)
    assert {r.item_id for r in res}.isdisjoint({13, 20, 22, 23})  # 파일 한 장이면 저장소 단위 항목은 안 봄, 23 무료판은 뺌


def test_quick_api_endpoints(monkeypatch):
    client = TestClient(api.app)
    monkeypatch.setattr(api.quick, "quick_url", lambda url: {"mode": "quick_url", "url": url})
    assert client.post("/quick/url", json={"url": "demo.example"}).json()["url"] == "https://demo.example"
    r = client.post("/quick/code", json={"files": [{"path": "a.py", "text": "print(1)"}]})
    assert r.status_code == 200 and r.json()["mode"] == "quick_code"


def _zip(entries):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for name, data in entries:
            z.writestr(name, data)
    return b.getvalue()


def test_zip_upload_is_whole_project_and_strips_top_folder():
    from scanner.code_input import from_upload
    code = from_upload("app.zip", _zip([("app-main/README.md", "## 실행\npip install -r requirements.txt"),
                                        ("app-main/requirements.txt", "requests==2.32.3"),
                                        ("app-main/main.py", "import requests"),
                                        ("app-main/node_modules/a/index.js", "x"), ("app-main/logo.png", "PNG")]))
    assert code.complete and sorted(f.path for f in code.files) == ["README.md", "main.py", "requirements.txt"]
    res = {r.item_id: r.status for r in quick.code_results(code)}
    assert set(res) <= set(quick.FREE_ITEMS) and 22 not in res and res[13] is Status.PASS and 20 in res  # zip이면 13·20번도 (2026-11-29)


@pytest.mark.parametrize("entries, why", [
    ([("../evil.py", "x")], "잘못된 경로"),
    ([("/etc/passwd", "x")], "잘못된 경로"),
    ([("big.txt", "a" * 3_000_000)], None),  # 500KB 넘는 파일은 건너뜀 (오류 아님)
])
def test_zip_guards(entries, why):
    from scanner.code_input import CodeInputError, from_zip
    if why:
        with pytest.raises(CodeInputError, match=why):
            from_zip(_zip(entries))
    else:
        assert from_zip(_zip(entries)).files == []


def test_zip_bomb_is_never_fully_inflated():
    # 100MB짜리 "0"을 압축한 폭탄: 머리글 크기로 건너뛰고, 머리글을 속여도 파일마다 500KB+1까지만 푼다
    from scanner.code_input import from_zip
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("bomb.txt", "0" * 100_000_000)
    data = b.getvalue()
    assert len(data) < 200_000
    t = time.monotonic()
    code = from_zip(data)
    assert code.files == [] and code.skipped == ["bomb.txt"] and time.monotonic() - t < 1


def test_lying_header_is_capped(monkeypatch):
    # 머리글에 작게 적힌 큰 파일: 읽는 양은 MAX_FILE_BYTES+1로 제한 → 건너뜀
    from scanner import code_input
    from scanner.code_input import from_zip
    data = _zip([("a.txt", "x" * 600_000)])
    real = zipfile.ZipFile.infolist

    def lying(self):
        infos = real(self)
        for i in infos:
            i.file_size = 10
        return infos
    monkeypatch.setattr(zipfile.ZipFile, "infolist", lying)
    try:
        code = from_zip(data)
    except zipfile.BadZipFile:  # 파이썬이 크기 불일치를 알아채고 멈추는 것도 안전한 결과
        return
    assert code.files == [] and code.skipped == ["a.txt"]


def test_not_a_zip_and_single_file_upload():
    from scanner.code_input import CodeInputError, from_upload, from_zip
    with pytest.raises(CodeInputError, match="zip 파일이 아님"):
        from_zip(b"hello")
    one = from_upload("bot.py", b"print(1)")
    assert not one.complete and one.files[0].path == "bot.py"


def test_upload_api():
    client = TestClient(api.app)
    r = client.post("/quick/upload", files={"file": ("p.zip", _zip([("p/a.py", "print(1)")]), "application/zip")})
    assert r.status_code == 200 and r.json()["mode"] == "quick_code"
    r = client.post("/quick/upload", files={"file": ("p.zip", _zip([("../x.py", "1")]), "application/zip")})
    assert r.status_code == 400


# ---- 5·11번 규칙 확정분 (무료) ----
from scanner.code_input import CodeFile, CodeInput  # noqa: E402


def repo(*files, complete=True):
    return CodeInput([CodeFile(p, t) for p, t in files], complete=complete)


AI = "resp = client.chat.completions.create(model='gpt', messages=[{'role': 'user', 'content': text}])"


@pytest.mark.parametrize("files, want", [
    ((("a.py", AI),), Status.FAIL),                                          # 제한 단서 전혀 없음
    ((("a.py", AI + ", max_tokens=500)"),), Status.NOT_CHECKED),            # 응답 상한 있음 → 정밀 점검
    ((("a.py", AI), ("cfg.py", "DAILY_LIMIT = 20")), Status.NOT_CHECKED),    # 다른 파일의 횟수 제한도 단서
    ((("a.py", "q = text[:1000]\n" + AI),), Status.NOT_CHECKED),          # 입력 자르기
    ((("a.py", "print(1)"),), Status.NOT_APPLICABLE),
    ((("README.md", AI),), Status.NOT_APPLICABLE),                          # 설명서의 예시는 코드가 아님
])
def test_05_lite(files, want):
    assert quick._check_05_lite(repo(*files)).status is want


def test_05_lite_pasted_part_is_not_a_certain_fail():
    assert quick._check_05_lite(repo(("a.py", AI), complete=False)).status is Status.NOT_CHECKED


@pytest.mark.parametrize("text, want", [
    ("import shutil\nshutil.rmtree(out_dir)", Status.FAIL),
    ("for f in os.listdir(d):\n    os.remove(os.path.join(d, f))", Status.FAIL),
    ("fs.rmSync(dir, { recursive: true, force: true })", Status.FAIL),
    ("subprocess.run('rm -rf build', shell=True)", Status.FAIL),
    ("if input('정말 지울까요? (y/n) ') == 'y':\n    shutil.rmtree(d)", Status.NOT_CHECKED),  # 확인 단서
    ("os.remove(tmp_path)", Status.NOT_CHECKED),            # 하나만 지움 → 애매 (임시 파일일 수 있음)
    ("shots.splice(i, 1)", Status.NOT_CHECKED),             # 게임 화면 효과 → 무료에서 실패로 잡지 않음
    ("print('hello')", Status.PASS),
])
def test_11_lite(text, want):
    assert quick._check_11_lite(repo(("tool.py" if "(" in text else "x.js", text))).status is want


@pytest.mark.parametrize("text, want", [
    ('cur.execute(f"SELECT * FROM t WHERE id = {uid}")', Status.FAIL),
    ('db.query("SELECT * FROM t WHERE id = " + uid)', Status.FAIL),
    ("await sql.$queryRawUnsafe(`SELECT * FROM t WHERE id = ${id}`)", Status.FAIL),
    ('os.system("convert " + path)', Status.FAIL),
    ('subprocess.run(f"zip {name}", shell=True)', Status.FAIL),
    ('subprocess.run("ls -al", shell=True)', Status.NOT_CHECKED),       # 고정 명령 → 실패 아님 (실행 코드는 있음)
    ('cur.execute("SELECT * FROM t WHERE id = ?", (uid,))', Status.NOT_CHECKED),  # 자리표시
    ('# cur.execute(f"SELECT {x}")', Status.NOT_CHECKED),               # 주석 줄은 실패로 안 봄
    ("print('hello')", Status.PASS),
])
def test_09_lite(text, want):
    assert quick._check_09_lite(repo(("db.py" if not text.startswith("await") else "db.js", text))).status is want


def test_summary_has_no_evidence_besides_keys():
    fetch, request = fake_net()
    card = quick.summarize(quick.url_results(SITE, fetch=fetch, request=request), "quick_url")
    assert KEY[:10] not in str(card)
    assert set(card) == {"mode", "seconds", "alarms", "clear", "blocked", "grades", "others", "polish"}
    assert all(set(g) == {"key", "name", "grade", "why"} for g in card["grades"])


def test_grade_why_lists_only_missing_cell_names():
    from scanner import grades
    g = grades.web_basic({"https": True, "redirect": False, "hsts_age": 31536000, "frame": True, "nosniff": True, "csp": True})
    assert g.grade == "C" and grades.why(g) == "http 넘김 빠짐"
    a = grades.web_basic({"https": True, "redirect": True, "hsts_age": 31536000, "frame": True, "nosniff": False})
    assert a.grade == "A" and grades.why(a) == "S까지 nosniff · CSP·preload"
    s = grades.web_basic({"https": True, "redirect": True, "hsts_age": 31536000, "frame": True, "nosniff": True, "csp": True})
    assert s.grade == "S" and grades.why(s) == ""
    f = grades.web_basic({"https": False})
    assert f.grade == "F" and grades.why(f) == "https 없음"


def test_policy_effective_date_variants():
    from scanner.grades import POLICY_CELLS
    p = POLICY_CELLS["시행일"]
    for t in ("2026년 11월 28일 : 처음 시행", "최종 수정일 2025.02.03", "개정일 2025-02-03", "2025. 3. 1. 시행", "Last updated: March 1"):
        assert p.search(t), t
    for t in ("시행일은 오픈 전에 정해요", "수정할 수 있습니다 2025년"):
        assert not p.search(t), t  # 칸·빠진 것은 유료에서


def test_policy_items_and_contact_variants():
    from scanner.grades import POLICY_CELLS
    items, contact = POLICY_CELLS["수집 항목"], POLICY_CELLS["문의처"]
    for t in ("1. 처리하는 정보 정보 언제 왜 닉네임", "최소 수집 : 유튜브 읽기 전용 권한", "받는 정보: 닉네임"):
        assert items.search(t), t
    for t in ("6. 연락처 텔레그램 @insaengbeting", "문의 이메일: [email\xa0protected]", "이메일: help@x.kr"):
        assert contact.search(t), t
    assert not contact.search("이름, 연락처, 이메일, 결제 정보는 받지 않습니다")


def test_hsts_preloaded_platforms_and_meta_csp():
    from scanner import grades
    assert grades.hsts_preloaded("card-for-me.sam030216.workers.dev") and grades.hsts_preloaded("plainfeed.app")
    assert grades.hsts_preloaded("x.github.io") and not grades.hsts_preloaded("codinggunghap.com")
    g = grades.web_basic({"https": True, "redirect": False, "hsts_age": 0, "preloaded": True, "preload": True,
                          "frame": True, "nosniff": True, "csp": True})
    assert g.grade == "S", g
    assert grades._meta_csp('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'">') == "default-src 'none'"


def test_finish_group_cells_from_24_26():
    from scanner import grades
    r = {24: CheckResult(24, Status.FAIL, ["og:image 없음 (공유 미리보기 이미지)"]), 26: CheckResult(26, Status.FAIL, ["토스페이먼츠 테스트 키 노출: test_ck_..."])}
    g = grades.finish_group(r, '<meta property="og:description" content="좋은 앱입니다">')
    assert g.grade == "B" and g.note == "미리보기 이미지 없음 · 테스트 키 남음"
    ok = {24: CheckResult(24, Status.PASS, []), 26: CheckResult(26, Status.PASS, [])}
    assert grades.finish_group(ok, '<meta name="description" content="좋은 앱입니다">').grade == "S"
    assert grades.finish_group(ok, "<html></html>").grade == "A"


def test_injection_only_keeps_front_clear():
    """9번(인젝션)은 카드 뒷면 → 앞면 '키·DB 노출 없음' 판단에서 뺌 (2026-12-01 사용자)."""
    card = quick.quick_code(from_pasted([("db.py", "def find(q):\n    cur.execute(f\"SELECT * FROM t WHERE name = '{q}'\")\n")]))
    assert any(a["id"] == 9 for a in card["alarms"]) and card["clear"] is True

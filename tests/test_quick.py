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
    assert card["critical_problem"] and card["keys"] and KEY not in card["keys"][0]
    assert quick.REISSUE in card["notices"]
    assert "18가지 중 10가지" in card["scope"] and "13가지 더" in card["scope"]
    assert 0 <= card["score"]["value"] < 100


def test_details_are_hidden_except_keys():
    res = [CheckResult(15, Status.FAIL, ["X-Frame-Options 없음"]), CheckResult(1, Status.PASS, [])]
    card = quick.summarize(res, "quick_url")
    assert "X-Frame-Options" not in str(card)
    assert card["problems"] == {"count": 1, "by_group": {"웹 배포": 1}}


def test_score_hidden_when_too_few_items_checked():
    card = quick.summarize([CheckResult(24, Status.FAIL, []), CheckResult(14, Status.PASS, [])], "quick_url")
    assert card["score"]["value"] is None and "점수 없음" in card["score"]["note"]


def R(i, s):
    return CheckResult(i, s, [])


ITEMS10 = (1, 2, 3, 14, 15, 17, 23, 24, 26, 28)


def expected(fails):
    """항목별 가중치(scoring.ITEM_WEIGHT, 2026-11-27)로 손 계산한 기대값."""
    from scanner.scoring import ITEM_WEIGHT, SEVERITY
    total = sum(ITEM_WEIGHT[i] for i in ITEMS10)
    kept = total - sum(ITEM_WEIGHT[i] for i in fails)
    crit = sum(SEVERITY[i] == "치명" for i in fails)
    return round(100 * kept / total * 0.6 ** crit)


@pytest.mark.parametrize("fails", [(24, 28), (15, 26), (1,), (1, 2)])
def test_free_score_weights(fails):
    res = [R(i, Status.FAIL if i in fails else Status.PASS) for i in ITEMS10]
    assert quick.free_score(res)["value"] == expected(fails)


def test_free_scores_are_not_round_numbers_for_typical_cases():
    vals = [quick.free_score([R(i, Status.FAIL if i in f else Status.PASS) for i in ITEMS10])["value"]
            for f in [(24, 28), (15, 26), (1,), (1, 2)]]
    assert vals == [91, 87, 49, 25] or all(v % 5 for v in vals[:3])  # 딱 떨어지는 숫자가 줄었는지 (식이 바뀌면 이 줄만 고침)


def test_key_leak_scores_far_below_cosmetic_problems():
    one_key = [R(i, Status.FAIL if i == 1 else Status.PASS) for i in ITEMS10]
    many_cosmetic = [R(i, Status.FAIL if i in (23, 24, 28) else Status.PASS) for i in ITEMS10]
    assert quick.free_score(one_key)["value"] < 60 < quick.free_score(many_cosmetic)["value"]


def test_free_score_is_monotone_and_deterministic():
    items = (1, 2, 3, 5, 8, 11, 13, 19, 21, 24)
    prev = -1
    for n_fail in range(10, -1, -1):  # 고칠수록 점수가 오른다
        res = [R(i, Status.FAIL if k < n_fail else Status.PASS) for k, i in enumerate(items)]
        v = quick.free_score(res)["value"]
        assert v == quick.free_score(res)["value"]
        crit_left = sum(1 for k, i in enumerate(items) if k < n_fail and i in (1, 2, 3))
        assert v >= prev  # 고쳐서 내려가는 일은 없음
        if crit_left == 0:
            assert v > prev  # 치명 문제가 없으면 하나 고칠 때마다 오름 (치명이 여러 개 남은 바닥권은 반올림으로 같을 수 있음)
        prev = v


def test_all_pass_loses_a_point_per_not_applicable_up_to_5():
    res = [R(i, Status.PASS) for i in (1, 2, 3, 8)] + [R(i, Status.NOT_APPLICABLE) for i in (13, 19, 20, 21, 22, 23, 24)]
    assert quick.free_score(res)["value"] == 95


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
    card = quick.summarize(res, "quick_code")
    assert card["score"]["value"] is not None and card["keys"]
    assert {r.item_id for r in res}.isdisjoint({13, 20, 22})  # 파일 한 장이면 저장소 단위 항목은 안 봄, 20·22는 무료에서 뺌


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
    assert set(res) <= set(quick.FREE_ITEMS) and not {20, 22} & set(res) and res[13] is Status.PASS  # zip이면 13번도 (2026-11-27 17가지)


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


def test_free_card_marks_held_score():
    res = [R(1, Status.UNKNOWN), R(2, Status.UNKNOWN), R(3, Status.UNKNOWN), R(23, Status.PASS), R(24, Status.PASS)]
    s = quick.free_score(res)
    assert s["value"] is None and s.get("held") and "보류" in s["note"]


def test_summary_items_are_titles_and_statuses_only():
    fetch, request = fake_net()
    card = quick.summarize(quick.url_results(SITE, fetch=fetch, request=request), "quick_url")
    assert [i["id"] for i in card["items"]] == [i for i in quick.FREE_ITEMS if i in quick.QUICK_URL_ITEMS]
    assert all(set(i) == {"id", "title", "status"} for i in card["items"])
    assert KEY not in str(card["items"])

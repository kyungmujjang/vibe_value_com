"""점검 항목 7·27·28 테스트. 브라우저 테스트는 이 컴퓨터 안의 시험 서버만 쓴다."""
import pytest

from scanner.checks import check_07_admin_no_auth as c07
from scanner.checks import check_27_request_flood as c27
from scanner.checks import check_28_button_visibility as c28
from scanner.result import Status
from tests.test_collect import _serve, needs_browser

SITE = "https://demo.example/"
HOME = c07.Rendered(SITE, 200, "공지사항", "우리반 공지사항\n공지 목록", False)


def fake_render(pages):
    def render(urls):
        return [HOME if u == SITE else pages.get(u, c07.Rendered(u, 404, "", "404 NOT_FOUND", False)) for u in urls]
    return render


# --- 7번 ---

def test_07_admin_screen_without_login_fails():
    admin = c07.Rendered(SITE + "admin", 200, "관리자 - 공지사항", "관리자 페이지\n공지 추가\n공지 전체 삭제", False)
    r = c07.check(SITE, render=fake_render({SITE + "admin": admin}))
    assert r.status is Status.FAIL and "/admin" in r.evidence[0]


def test_07_spa_fallback_same_as_home_passes():
    same = c07.Rendered(SITE + "admin", 200, HOME.title, HOME.text, False)
    assert c07.check(SITE, render=fake_render({SITE + "admin": same})).status is Status.PASS


def test_07_login_screen_and_spa_404_screen_pass():
    login = c07.Rendered(SITE + "admin", 200, "관리자 로그인", "관리자 로그인\n비밀번호", True)
    nf = c07.Rendered(SITE + "dashboard", 200, "공지사항", "페이지를 찾을 수 없습니다 (dashboard)", False)
    r = c07.check(SITE, render=fake_render({SITE + "admin": login, SITE + "dashboard": nf}))
    assert r.status is Status.PASS


def test_07_other_page_without_admin_cue_passes():
    about = c07.Rendered(SITE + "manage", 200, "소개", "우리 동아리 소개", False)
    assert c07.check(SITE, render=fake_render({SITE + "manage": about})).status is Status.PASS


def test_07_home_not_opening_is_unknown():
    def render(urls):
        return [c07.Rendered(u, 0, "", "", False) for u in urls]
    assert c07.check(SITE, render=render).status is Status.UNKNOWN


# --- 27번 ---

def test_27_same_url_10_times_fails_and_hides_query():
    obs = c27.Observation(200, [SITE] + [SITE + "trips.json?key=SECRET"] * 10)
    r = c27.judge(obs)
    assert r.status is Status.FAIL and "10회" in r.evidence[0] and "SECRET" not in r.evidence[0]


def test_27_nine_times_or_changing_query_passes():
    assert c27.judge(c27.Observation(200, [SITE + "a.json"] * 9)).status is Status.PASS
    # 9호 Firestore 실시간 연결: 쿼리가 매번 달라 같은 주소가 아님
    listen = [f"https://firestore.googleapis.com/Listen/channel?RID={i}" for i in range(20)]
    assert c27.judge(c27.Observation(200, listen)).status is Status.PASS


def test_27_cross_site_requests_are_counted():
    obs = c27.Observation(200, ["https://api.openai.example/v1/chat"] * 12)
    assert c27.judge(obs).status is Status.FAIL


def test_27_browser_failure_is_unknown():
    def broken(url):
        raise RuntimeError
    assert c27.check(SITE, watch=broken).status is Status.UNKNOWN


# --- 28번 (판정) ---

def test_28_any_problem_fails_and_clean_passes():
    assert c28.judge(c28.ButtonScan(200)).status is Status.PASS
    r = c28.judge(c28.ButtonScan(200, too_small=["× (16×16px)"]))
    assert r.status is Status.FAIL and "16×16" in r.evidence[0]
    assert c28.judge(c28.ButtonScan(500)).status is Status.UNKNOWN


# --- 실제 브라우저 ---

PAGE_28 = """<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>button{min-width:44px;min-height:44px} .u{text-decoration:underline} .faint{color:#ccc;background:#fff}
#x{width:16px;height:16px;min-width:0;min-height:0;padding:0} .link{background:none;border:0;text-decoration:underline}</style></head>
<body><main>
<div id="fake">다음 단계로</div>
<span class="u">밑줄만 있는 글자</span>
<button class="faint">흐린 버튼</button>
<button id="x">×</button>
<button><svg width="20" height="20"></svg></button>
<button class="link">밑줄 모양 진짜 버튼</button>
<article id="card"><h3>카드</h3><details><summary>자세히</summary>내용</details></article>
<a href="#top">정상 링크</a> <button>정상 버튼</button>
</main><script>
document.getElementById('fake').addEventListener('click', () => {});
document.getElementById('card').addEventListener('click', () => {});
</script></body></html>"""

CLEAN_28 = """<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>button{min-width:44px;min-height:44px}</style></head><body><main>
<a href="#a">정상 링크</a> <button aria-label="닫기">×</button> <button>저장</button></main></body></html>"""


@pytest.fixture
def site(tmp_path):
    (tmp_path / "b.html").write_text(PAGE_28, encoding="utf-8")
    (tmp_path / "clean.html").write_text(CLEAN_28, encoding="utf-8")
    (tmp_path / "poll.html").write_text(
        "<html><body><script>setInterval(()=>fetch('data.json'),100)</script></body></html>", encoding="utf-8")
    (tmp_path / "data.json").write_text("{}", encoding="utf-8")
    (tmp_path / "admin.html").write_text("<html><head><meta charset='utf-8'><title>관리자</title></head><body>관리자 페이지 <button>전체 삭제</button></body></html>", encoding="utf-8")
    (tmp_path / "index.html").write_text("<html><head><meta charset='utf-8'><title>홈</title></head><body>첫 화면</body></html>", encoding="utf-8")
    srv, base = _serve(tmp_path)
    yield base
    srv.shutdown()


@needs_browser
def test_28_real_browser_finds_planted_and_skips_traps(site):
    s = c28.scan_buttons(site + "b.html")
    assert [t for t in s.fake_buttons if "다음 단계로" in t] and not [t for t in s.fake_buttons if "카드" in t]
    assert s.underlined == ["밑줄만 있는 글자"]  # 밑줄 모양 진짜 버튼은 제외
    assert any("흐린 버튼" in t for t in s.low_contrast)
    assert any("16×16" in t for t in s.too_small)
    assert s.no_name
    assert c28.check(site + "clean.html").status is Status.PASS


@needs_browser
def test_27_real_browser_counts_polling(site):
    obs = c27.observe(site + "poll.html", observe_ms=2000)
    assert c27.judge(obs).status is Status.FAIL


@needs_browser
def test_07_real_browser(site, monkeypatch):
    monkeypatch.setattr(c07, "ADMIN_PATHS", ("/admin.html", "/nope"))
    r = c07.check(site)
    assert r.status is Status.FAIL and "/admin.html" in r.evidence[0]


def test_07_browser_download_error_falls_back_to_status():
    # 맞후임(2026-11-26): 없는 경로가 Content-Type 없이 404 → 브라우저가 다운로드로 받아 goto 실패 → 확인 불가로 나오던 문제
    from scanner.checks import check_07_admin_no_auth as c07
    from scanner.http import Response

    class Tab:
        def goto(self, *a, **k):
            raise RuntimeError("Page.goto: Download is starting")

    got = c07.render_on(Tab(), ["https://demo.example/admin"], request=lambda u: Response(u, 404, {}, ""))
    assert got[0].status == 404 and got[0].text == ""

    def broken(u):
        raise OSError("down")

    assert c07.render_on(Tab(), ["https://demo.example/admin"], request=broken)[0].status == 0

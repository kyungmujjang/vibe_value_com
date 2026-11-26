"""합친 브라우저 점검 테스트. 이 컴퓨터 안의 시험 서버만 쓴다."""
import pytest

from scanner import browser_session as bs
from scanner.checks import check_07_admin_no_auth as c07
from scanner.checks import check_18_privacy_consent as c18
from scanner.checks import check_23_mobile as c23
from scanner.checks import check_25_unfinished as c25
from scanner.checks import check_26_dev_settings as c26
from scanner.checks import check_27_request_flood as c27
from scanner.checks import check_28_button_visibility as c28
from scanner.collect import PageSources
from scanner.result import Status
from tests.test_collect import _serve, needs_browser

HOME = """<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>시험 앱</title></head><body>
<h1>시험 앱 (데모)</h1><p>결제 테스트 모드</p>
<div style="width:900px">넓은 상자</div>
<form><label>이메일 <input type="email"></label><button id="go">가입</button></form>
<button id="empty">빈 버튼</button>
<button aria-label="닫기" style="width:16px;height:16px;padding:0;min-width:0;min-height:0">×</button>
<script>
document.getElementById('empty').addEventListener('click', () => {});
setInterval(() => fetch('poll.json'), 200);
</script></body></html>"""
ADMIN = "<!doctype html><html><head><meta charset='utf-8'><title>관리자</title></head><body>관리자 페이지</body></html>"


@pytest.fixture
def site(tmp_path):
    (tmp_path / "index.html").write_text(HOME, encoding="utf-8")
    (tmp_path / "admin.html").write_text(ADMIN, encoding="utf-8")
    (tmp_path / "poll.json").write_text("{}", encoding="utf-8")
    srv, base = _serve(tmp_path)
    yield base
    srv.shutdown()


@needs_browser
def test_one_session_feeds_all_browser_checks(site, monkeypatch):
    monkeypatch.setattr(c07, "ADMIN_PATHS", ("/admin.html", "/nope"))
    s = bs.run_session(site, observe_ms=3000, settle_ms=500)
    assert not [k for k, v in s.parts.items() if isinstance(v, Exception)]
    assert c23.check(site, session=s).status is Status.FAIL  # viewport 없음 + 900px
    assert c18.check(site, session=s).status is Status.FAIL  # 이메일 칸, 처리방침 없음
    assert c25.check(site, session=s).status is Status.FAIL  # (데모) + 빈 버튼
    r26 = c26.check(site, session=s, page=PageSources(site, [(site, HOME)], []))
    assert r26.status is Status.FAIL  # 화면 "테스트 모드"
    assert c27.check(site, session=s).status is Status.FAIL  # 200ms마다 같은 주소
    assert c28.check(site, session=s).status is Status.FAIL  # 16×16 닫기 버튼
    r07 = c07.check(site, session=s)
    assert r07.status is Status.FAIL and "/admin.html" in r07.evidence[0]


@needs_browser
def test_request_window_is_fixed_even_if_reading_is_slow(site):
    # 3초 창: 200ms마다 요청 → 최대 약 15회. 창이 늘어나면 더 많이 센다.
    s = bs.run_session(site, observe_ms=3000, settle_ms=2500)
    polls = sum(1 for u in s.get("requests").requests if u.endswith("poll.json"))
    assert 5 <= polls <= 16


def test_failed_part_makes_only_that_item_unknown():
    s = bs.BrowserSession("https://demo.example/", 200, {
        "mobile": RuntimeError("읽기 실패"),
        "requests": c27.Observation(200, ["https://demo.example/"]),
    })
    assert c23.check("https://demo.example/", session=s).status is Status.UNKNOWN
    assert c27.check("https://demo.example/", session=s).status is Status.PASS
    assert c18.check("https://demo.example/", session=s).status is Status.UNKNOWN  # 자료 없음


def test_page_not_opening_marks_all_parts():
    def boom(*a, **k):
        raise RuntimeError
    s = bs.BrowserSession("https://x.example/")
    for name in ("mobile", "forms", "text", "unfinished", "buttons", "requests", "admin"):
        s.parts[name] = TimeoutError()
    for mod in (c07, c18, c23, c25, c27, c28):
        assert mod.check("https://x.example/", session=s).status is Status.UNKNOWN

"""점검 항목 23·24 테스트. 23번 브라우저 테스트는 이 컴퓨터 안의 시험 서버만 쓴다."""
import pytest

from scanner.checks import check_23_mobile as c23
from scanner.checks import check_24_title_og as c24
from scanner.collect import PageSources
from scanner.result import Status
from tests.fakeweb import FakeWeb
from tests.test_collect import _serve, needs_browser

SITE = "https://demo.example/"
VP = '<meta name="viewport" content="width=device-width, initial-scale=1">'


# --- 23번 (판정) ---

def test_23_viewport_and_fit_passes():
    assert c23.judge(c23.MobileMeasure(200, "width=device-width", 390)).status is Status.PASS


def test_23_overflow_fails_compared_to_device_width():
    # 4호: 문서 폭 1116 (innerWidth도 1116이 되므로 기기 폭과 비교)
    r = c23.judge(c23.MobileMeasure(200, "width=device-width", 1116))
    assert r.status is Status.FAIL and "1116" in r.evidence[0]


def test_23_missing_viewport_fails():
    r = c23.judge(c23.MobileMeasure(200, None, 390))
    assert r.status is Status.FAIL and "viewport" in r.evidence[0]


def test_23_page_not_opening_or_browser_failure_is_unknown():
    assert c23.judge(c23.MobileMeasure(500, None, 0)).status is Status.UNKNOWN

    def broken(url):
        raise RuntimeError("no browser")

    assert c23.check(SITE, measure=broken).status is Status.UNKNOWN


# --- 23번 (실제 브라우저) ---

@pytest.fixture
def site(tmp_path):
    (tmp_path / "ok.html").write_text(f"<html><head>{VP}</head><body><p>안녕</p></body></html>", encoding="utf-8")
    (tmp_path / "wide.html").write_text(
        f"<html><head>{VP}</head><body><div style='width:1100px'>넓은 표</div></body></html>", encoding="utf-8")
    (tmp_path / "novp.html").write_text("<html><body><p>안녕</p></body></html>", encoding="utf-8")
    srv, base = _serve(tmp_path)
    yield base
    srv.shutdown()


@needs_browser
def test_23_real_browser(site):
    assert c23.check(site + "ok.html").status is Status.PASS
    r = c23.check(site + "wide.html")
    assert r.status is Status.FAIL and "문서 폭" in r.evidence[0]
    assert c23.check(site + "novp.html").status is Status.FAIL


# --- 24번 ---

PNG = (200, {"Content-Type": "image/png"}, "\x89PNG")


def head(title="골목 플리마켓", og=True, image="https://demo.example/og.png"):
    t = f"<title>{title}</title>" if title is not None else ""
    o = (f'<meta property="og:title" content="{title}"><meta property="og:image" content="{image}">') if og else ""
    return f"<html><head>{t}{o}</head><body></body></html>"


def test_24_good_page_passes():
    web = FakeWeb({SITE: (200, {}, head()), SITE + "og.png": PNG})
    assert c24.check(SITE, request=web).status is Status.PASS


@pytest.mark.parametrize("title", ["Vite App", "React App", "Create Next App", "Document", "  vite + react + ts "])
def test_24_default_titles_fail(title):
    web = FakeWeb({SITE: (200, {}, head(title)), SITE + "og.png": PNG})
    r = c24.check(SITE, request=web)
    assert r.status is Status.FAIL and "기본값" in r.evidence[0]


def test_24_missing_og_fails():
    # 1호: 제목은 정상이지만 og 태그 없음
    r = c24.check(SITE, request=FakeWeb({SITE: (200, {}, head(og=False))}))
    assert r.status is Status.FAIL
    assert any("og:title" in e for e in r.evidence) and any("og:image" in e for e in r.evidence)


def test_24_og_image_not_opening_fails():
    web = FakeWeb({SITE: (200, {}, head())})  # og.png → 404
    r = c24.check(SITE, request=web)
    assert r.status is Status.FAIL and "열리지 않음" in r.evidence[0]
    web = FakeWeb({SITE: (200, {}, head()), SITE + "og.png": (200, {"Content-Type": "text/html"}, "<html>")})
    assert c24.check(SITE, request=web).status is Status.FAIL  # 단일 페이지 앱의 대체 응답


def test_24_relative_og_image_passes_with_recommendation():
    web = FakeWeb({SITE: (200, {}, head(image="/og.png")), SITE + "og.png": PNG})
    r = c24.check(SITE, request=web)
    assert r.status is Status.PASS and any("절대 주소" in e for e in r.evidence)


def test_24_og_image_request_failure_is_unknown():
    web = FakeWeb({SITE: (200, {}, head()), SITE + "og.png": TimeoutError()})
    assert c24.check(SITE, request=web).status is Status.UNKNOWN


def test_24_uses_raw_html_from_page_and_meta_attribute_order():
    html = "<title>독서 기록장</title><meta content='독서' property='og:title'><meta content=\"/og.png\" property=\"og:image\">"
    pg = PageSources(SITE, [(SITE, html)], [])
    web = FakeWeb({SITE + "og.png": PNG})
    assert c24.check(SITE, request=web, page=pg).status is Status.PASS
    assert SITE not in web.asked  # 첫 화면은 다시 받지 않음

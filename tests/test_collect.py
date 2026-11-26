"""공통 수집 함수(scanner/collect.py) 테스트.

2026-11-25 맞후임 앱(실제 배포 앱)에서 발견한 문제를 재현한다:
  boot.js가 `s.src = "js/" + name + ".js"`로 JS 37개를 불러서, 정적 수집은 2개만 읽고 "통과"를 냈다.
브라우저 테스트는 이 컴퓨터 안의 시험 서버(127.0.0.1)만 쓰고, 브라우저가 없으면 건너뛴다.
"""
import http.server
import threading
from functools import partial

import pytest

from scanner import collect as C
from scanner.checks.check_01_api_keys import check
from scanner.result import Status

BODY = "FAKE" + "x" * 28  # 진짜 키가 아님


def fake_openai() -> str:
    return "sk" + "-" + "proj" + "-" + BODY


SITE = "https://demo.example/"


# --- 추정 경로 (대체 데이터 파일·서비스 워커) ---

def test_fallback_file_and_service_worker_are_followed():
    pages = {
        SITE: '<script src="js/boot.js"></script>',
        SITE + "js/boot.js": 'const s=document.createElement("script");s.src="js/data.js";'
                             'navigator.serviceWorker.register("sw.js");',
        SITE + "js/data.js": "const DATA=[]",
        SITE + "sw.js": f'const k="{fake_openai()}"',
    }
    r = check(SITE, fetch=pages.__getitem__)
    assert r.status is Status.FAIL and "sw.js" in r.evidence[0]


def test_missing_guessed_path_is_not_a_problem():
    pages = {
        SITE: '<script src="js/boot.js"></script>',
        SITE + "js/boot.js": 'const help="jquery.min.js 를 쓰지 않아요"; load("js/none.js")',
    }
    r = check(SITE, fetch=pages.__getitem__)
    assert r.as_tuple() == (1, Status.PASS, [])


def test_guessed_path_answered_with_html_is_ignored():
    # 단일 페이지 앱은 없는 주소에도 첫 화면 HTML을 돌려준다
    html = '<html><script src="/main.js"></script></html>'
    seen = []

    def fetch(u):
        seen.append(u)
        if u == SITE:
            return html
        if u == SITE + "main.js":
            return 'route("pages/old.js")'
        return "<!doctype html><html>sk-proj-" + BODY + "</html>"  # 가짜 키가 든 HTML을 받아도 무시

    r = check(SITE, fetch=fetch)
    assert SITE + "pages/old.js" in seen
    assert r.status is Status.PASS


def test_guessed_paths_never_leave_the_site():
    asked = []
    pages = {SITE: '<script src="/a.js"></script>', SITE + "a.js": 'x("https://cdn.other.example/lib.js")'}

    def fetch(u):
        asked.append(u)
        return pages[u]

    check(SITE, fetch=fetch)
    assert all(u.startswith(SITE) for u in asked)


# --- 봇 차단 ---

class _Resp:
    def __init__(self, status, text):
        self.status_code, self.text = status, text

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(self.status_code)


def test_cloudflare_block_is_reported_as_blocked(monkeypatch):
    import requests

    sent = {}

    def fake_get(url, timeout, headers, allow_redirects=True):
        sent.update(headers)
        return _Resp(403, "error code: 1010\n")

    monkeypatch.setattr(requests, "get", fake_get)
    r = check(SITE, fetch=C.default_fetch)
    assert r.status is Status.UNKNOWN
    assert "자동 요청을 막음" in r.evidence[0]
    assert "Mozilla/5.0" in sent["User-Agent"]


# --- 브라우저 수집 + 정적 따라가기 합치기 (브라우저는 가짜) ---

def test_browser_failure_is_unknown_not_pass():
    pages = {SITE: "<html>hello</html>"}

    def broken_browser(url):
        raise RuntimeError("no chromium")

    r = check(SITE, fetch=pages.__getitem__, browser=broken_browser)
    assert r.status is Status.UNKNOWN
    assert any("브라우저 수집 실패" in e for e in r.evidence)


def test_browser_sources_are_scanned_and_followed():
    pages = {SITE + "js/late.js": f'const k="{fake_openai()}"'}

    def fake_browser(url):
        p = C.PageSources(url)
        p.add(url, '<script src="js/boot.js"></script>')
        p.add(url + "js/boot.js", 'load("js/" + n + ".js")')
        p.add(url + "js/dyn.js", 'import("./late.js")')  # 브라우저만 본 파일 → 거기서 다시 따라감
        return p

    r = check(SITE, fetch=pages.__getitem__, browser=fake_browser)
    assert r.status is Status.FAIL and "js/late.js" in r.evidence[0]


def test_browser_problem_makes_unknown():
    def fake_browser(url):
        p = C.PageSources(url)
        p.add(url, "<html></html>")
        p.problems.append("JS 수집 실패: https://demo.example/js/x.js (HTTP 500)")
        return p

    r = check(SITE, fetch={}.__getitem__, browser=fake_browser)
    assert r.status is Status.UNKNOWN


# --- 실제 브라우저 (시험 서버) ---

def _browser_available() -> bool:
    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            p.chromium.launch().close()
        return True
    except Exception:
        return False


needs_browser = pytest.mark.skipif(not _browser_available(), reason="Playwright 브라우저 없음")


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def _serve(root, log=None):
    class H(_Quiet):
        def do_GET(self):
            if log is not None:
                log.append(self.path)
            super().do_GET()

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), partial(H, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}/"


@pytest.fixture
def dynamic_site(tmp_path):
    """맞후임 boot.js와 같은 방식: 파일 이름을 실행 중에 만들어 부르고, 그중 하나에 가짜 키."""
    other_root = tmp_path / "other"
    other_root.mkdir()
    (other_root / "lib.js").write_text("window.LIB=1")
    other_log: list[str] = []
    other, other_url = _serve(other_root, other_log)

    root = tmp_path / "site"
    (root / "js").mkdir(parents=True)
    (root / "index.html").write_text(
        f'<html><body><script src="{other_url}lib.js"></script><script src="js/boot.js"></script></body></html>'
    )
    (root / "js" / "boot.js").write_text(
        'for (const n of ["util","main"]) { const s=document.createElement("script");'
        ' s.src="js/"+n+".js"; s.async=false; document.body.appendChild(s); }'
    )
    (root / "js" / "util.js").write_text("const util=1")
    (root / "js" / "main.js").write_text(f'const KEY="{fake_openai()}";')
    srv, url = _serve(root)
    yield url, other_log
    srv.shutdown()
    other.shutdown()


@needs_browser
def test_static_collection_misses_dynamic_loading(dynamic_site):
    """버그 재현: 정적 수집만 쓰면 동적으로 불린 main.js의 키를 놓치고 '통과'가 나온다."""
    url, _ = dynamic_site
    r = check(url, fetch=C.default_fetch)
    assert r.status is Status.PASS


@needs_browser
def test_browser_collection_finds_key_in_dynamic_script(dynamic_site):
    url, other_log = dynamic_site
    r = check(url, fetch=C.default_fetch, browser=partial(C.collect_browser, settle_ms=300))
    assert r.status is Status.FAIL
    assert "js/main.js" in r.evidence[0]
    assert BODY not in " ".join(r.evidence)  # 전체 키는 출력하지 않음
    assert other_log == []  # 다른 사이트에는 요청이 가지 않음


@needs_browser
def test_browser_reports_missing_dynamic_script(tmp_path):
    root = tmp_path / "site"
    root.mkdir()
    (root / "index.html").write_text(
        '<html><body><script>const s=document.createElement("script");'
        's.src="gone"+".js";document.body.appendChild(s);</script></body></html>'
    )
    srv, url = _serve(root)
    try:
        r = check(url, fetch=C.default_fetch, browser=partial(C.collect_browser, settle_ms=300))
    finally:
        srv.shutdown()
    assert r.status is Status.UNKNOWN
    assert any("gone.js" in e and "404" in e for e in r.evidence)

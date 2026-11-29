"""무료 점검 서버(Vercel 함수) 테스트: 열쇠·배포본 설정 없음·입력값 안 되돌림·브라우저 라이브러리 안 불러옴."""
import subprocess
import sys

import pytest
from fastapi.testclient import TestClient

from scanner import quick, quick_api
from scanner.api_common import token_ok

client = TestClient(quick_api.app)
FAKE_KEY = "sk" + "-proj-" + "FAKE" + "x" * 28


@pytest.fixture(autouse=True)
def env(monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setenv("VIBE_SCANNER_TOKEN", "t" * 40)


def test_token_required(monkeypatch):
    monkeypatch.setattr(quick, "quick_url", lambda url: {"grades": [], "url": url})
    body = {"url": "example.com"}
    assert client.post("/quick/url", json=body).status_code == 401
    assert client.post("/quick/url", json=body, headers={"X-Scanner-Token": "x" * 40}).status_code == 401
    r = client.post("/quick/url", json=body, headers={"X-Scanner-Token": "t" * 40})
    assert r.status_code == 200 and "grades" in r.json()
    assert r.headers["x-frame-options"] == "DENY"
    assert client.get("/health").json() == {"ok": True}


def test_deployed_without_token_blocks_all(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("VIBE_SCANNER_TOKEN")
    assert client.post("/quick/url", json={"url": "https://example.com"}).status_code == 503
    assert client.get("/health").status_code == 200


def test_token_compare():
    assert token_ok(None, None) and token_ok("a", "")
    assert not token_ok(None, "a") and not token_ok("", "a") and not token_ok("b", "a") and token_ok("a", "a")


def test_validation_error_does_not_echo_input():
    r = client.post("/quick/url", json={"url": [FAKE_KEY]}, headers={"X-Scanner-Token": "t" * 40})
    assert r.status_code == 422 and FAKE_KEY not in r.text


def test_code_endpoint_removed():
    """코드는 브라우저에서 점검 (2026-11-29) — 배포되는 점검 서버는 코드를 받지 않음."""
    r = client.post("/quick/code", json={"files": [{"path": "a.py", "text": "print(1)"}]}, headers={"X-Scanner-Token": "t" * 40})
    assert r.status_code in (404, 405)


def test_internal_address_refused(monkeypatch):
    from scanner import netguard
    monkeypatch.setattr(netguard, "ALLOW_PRIVATE", False)
    r = client.post("/quick/url", json={"url": "http://169.254.169.254/latest"}, headers={"X-Scanner-Token": "t" * 40})
    assert r.status_code == 400


def test_url_calls_quick(monkeypatch):
    monkeypatch.setattr(quick, "quick_url", lambda url: {"url": url})
    r = client.post("/quick/url", json={"url": "example.com"}, headers={"X-Scanner-Token": "t" * 40})
    assert r.json() == {"url": "https://example.com"}


def test_no_browser_or_ai_libraries():
    code = "import sys, scanner.quick_api; print([m for m in sys.modules if m.split('.')[0] in ('playwright','anthropic','axe_playwright_python')])"
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True).stdout.strip()
    assert out == "[]"


def test_json_says_utf8_so_korean_is_not_broken():
    r = client.post("/quick/url", json={"url": "https://example.com"})
    assert r.status_code == 401 and r.headers["content-type"] == "application/json; charset=utf-8"
    assert r.json() == {"detail": "허용되지 않은 요청"}
    assert client.get("/health").headers["content-type"] == "application/json; charset=utf-8"

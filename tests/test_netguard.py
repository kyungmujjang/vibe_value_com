"""내부망 막기(SSRF 방지) 테스트. 이 파일에서만 막기를 켠다."""
import pytest

from scanner import netguard
from scanner.collect import default_fetch
from scanner.netguard import BlockedTarget, browser_allows, check_url


@pytest.fixture(autouse=True)
def guard_on(monkeypatch):
    monkeypatch.setattr(netguard, "ALLOW_PRIVATE", False)
    netguard._resolves_public.cache_clear()


@pytest.mark.parametrize("url", [
    "http://127.0.0.1/", "http://localhost:8000/", "http://169.254.169.254/latest/meta-data/", "http://10.0.0.5/",
    "http://192.168.0.1/", "http://[::1]/", "http://metadata.google.internal/", "http://0.0.0.0/",
    "file:///etc/passwd", "ftp://example.com/", "javascript:alert(1)", "https://user:pw@example.com/",
    "http://printer.local/", "http://2130706433/",
])
def test_internal_or_bad_urls_blocked(url):
    with pytest.raises(BlockedTarget):
        check_url(url)


def test_name_resolving_to_private_is_blocked(monkeypatch):
    monkeypatch.setattr(netguard.socket, "getaddrinfo", lambda h, p: [(0, 0, 0, "", ("10.1.2.3", 0))])
    with pytest.raises(BlockedTarget):
        check_url("https://innocent-looking.example/")


def test_public_ip_and_name_allowed(monkeypatch):
    monkeypatch.setattr(netguard.socket, "getaddrinfo", lambda h, p: [(0, 0, 0, "", ("93.184.215.14", 0))])
    assert check_url("https://vuln-01-memo-real.vercel.app/")
    assert check_url("http://93.184.215.14/")


def test_browser_requests_to_internal_are_blocked_but_data_urls_pass():
    assert not browser_allows("http://169.254.169.254/latest/meta-data/")
    assert browser_allows("data:image/png;base64,AAAA")
    assert browser_allows("blob:https://x/1")


def test_redirect_into_internal_network_is_blocked(monkeypatch):
    import requests

    monkeypatch.setattr(netguard.socket, "getaddrinfo", lambda h, p: [(0, 0, 0, "", ("93.184.215.14", 0))])

    class R:
        status_code, text = 302, ""
        headers = {"location": "http://169.254.169.254/latest/meta-data/"}

    asked = []
    monkeypatch.setattr(requests, "get", lambda url, **kw: (asked.append(url), R())[1])
    with pytest.raises(BlockedTarget):
        default_fetch("https://public.example/")
    assert asked == ["https://public.example/"]  # 내부 주소에는 요청이 나가지 않음

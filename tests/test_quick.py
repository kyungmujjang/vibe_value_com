"""무료 빠른 점검 테스트. 인터넷 없이 돈다."""
import time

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
    assert "빠른 점검 8개 항목" in card["scope"]


def test_details_are_hidden_except_keys():
    res = [CheckResult(15, Status.FAIL, ["X-Frame-Options 없음"]), CheckResult(1, Status.PASS, [])]
    card = quick.summarize(res, "quick_url")
    assert "X-Frame-Options" not in str(card)
    assert card["problems"] == {"count": 1, "by_group": {"웹 배포": 1}}


def test_score_hidden_when_too_few_items_checked():
    card = quick.summarize([CheckResult(24, Status.FAIL, [])], "quick_url")
    assert card["scores"]["quality"]["value"] is None and "점수 없음" in card["scores"]["quality"]["note"]


def test_deadline_turns_slow_items_into_unknown_not_pass():
    fetch, request = fake_net(slow=0.4)
    t = time.monotonic()
    res = {r.item_id: r for r in quick.url_results(SITE, deadline=0.6, fetch=fetch, request=request)}
    assert time.monotonic() - t < 3
    # 첫 화면(0.4초)은 받았지만 JS는 마감에 걸림 → 키·개발 설정은 "없음"이 아니라 확인 불가
    for i in (1, 2, 3, 26):
        assert res[i].status is Status.UNKNOWN, (i, res[i])


def test_code_quick_items_and_no_network(monkeypatch):
    import scanner.checks.check_12_packages as c12
    monkeypatch.setattr(c12, "check", lambda *a, **k: (_ for _ in ()).throw(AssertionError("12번은 빠른 점검에서 안 부름")))
    code = from_pasted([("app.py", f'KEY = "{KEY}"\nimport requests\n')])
    res = quick.code_results(code)
    assert sorted(r.item_id for r in res) == list(quick.QUICK_CODE_ITEMS)
    card = quick.summarize(res, "quick_code")
    assert card["scores"]["solo"]["value"] is not None and card["keys"]


def test_quick_api_endpoints(monkeypatch):
    client = TestClient(api.app)
    monkeypatch.setattr(api.quick, "quick_url", lambda url: {"mode": "quick_url", "url": url})
    assert client.post("/quick/url", json={"url": "demo.example"}).json()["url"] == "https://demo.example"
    r = client.post("/quick/code", json={"files": [{"path": "a.py", "text": "print(1)"}]})
    assert r.status_code == 200 and r.json()["mode"] == "quick_code"

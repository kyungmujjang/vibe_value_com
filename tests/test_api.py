"""점검 서버(FastAPI) 테스트. 주소 점검 본체는 가짜로 바꿔 네트워크 없이 돈다."""
import time

import pytest
from fastapi.testclient import TestClient

from scanner import api, netguard
from scanner.result import CheckResult, Status

client = TestClient(api.app)
FAKE_KEY = "sk" + "-proj-" + "FAKE" + "x" * 28


@pytest.fixture(autouse=True)
def clean_jobs():
    api._jobs.clear()
    yield
    api._jobs.clear()


def fake_scan(url, proof=None, on_result=None):
    assert proof is None  # API는 소유 인증 증표를 만들지 않는다
    for r in (CheckResult(14, Status.PASS), CheckResult(1, Status.FAIL, ["OpenAI 키 노출: sk-proj-FA..."]),
              CheckResult(6, Status.NOT_CHECKED, ["소유 인증 전"])):
        on_result(r)
    return []


def wait_done(job_id, timeout=5):
    end = time.time() + timeout
    while time.time() < end:
        body = client.get(f"/scan/{job_id}").json()
        if body["status"] in ("done", "error"):
            return body
        time.sleep(0.05)
    raise AssertionError("시간 초과")


def test_url_scan_job_flow(monkeypatch):
    monkeypatch.setattr(api, "scan_url", fake_scan)
    r = client.post("/scan/url", json={"url": "vuln-01-memo-real.vercel.app"})
    assert r.status_code == 202
    job_id = r.json()["job_id"]
    assert len(job_id) >= 20
    body = wait_done(job_id)
    rep = body["report"]
    assert body["url"] == "https://vuln-01-memo-real.vercel.app"
    assert len(rep["items"]) == 29  # 28개 + 30번 (29번은 구현 예정)
    assert rep["critical_problem"] is True and rep["scores"]["solo"]["critical_failures"] == [1]
    assert any("재발급" in n for n in rep["notices"])
    item12 = next(i for i in rep["items"] if i["id"] == 12)
    assert item12["status"] == "미점검" and "코드" in item12["evidence"][0]
    assert rep["scores"]["solo"]["checked"] == 1 and rep["scores"]["solo"]["total"] == 10  # 1번
    assert rep["scores"]["share_security"]["checked"] == 1 and rep["scores"]["share_security"]["total"] == 11  # 14번
    assert rep["scores"]["quality"]["checked"] == 0 and rep["scores"]["quality"]["value"] is None


def test_internal_url_is_rejected(monkeypatch):
    monkeypatch.setattr(netguard, "ALLOW_PRIVATE", False)
    for url in ("http://169.254.169.254/latest/meta-data/", "http://localhost:3000", "file:///etc/passwd"):
        r = client.post("/scan/url", json={"url": url})
        assert r.status_code == 400, url
    assert api._jobs == {}


def test_unknown_job_404():
    assert client.get("/scan/nope").status_code == 404


def test_too_many_jobs_503(monkeypatch):
    monkeypatch.setattr(api, "_executor", type("E", (), {"submit": lambda self, *a: None})())
    for _ in range(api.MAX_WORKERS + api.MAX_PENDING):
        assert client.post("/scan/url", json={"url": "https://example.com"}).status_code == 202
    assert client.post("/scan/url", json={"url": "https://example.com"}).status_code == 503


def test_code_scan_masks_key_and_never_echoes_code():
    r = client.post("/scan/code", json={"files": [{"path": "app.py", "text": f'KEY = "{FAKE_KEY}"\n'}]})
    assert r.status_code == 200
    rep = r.json()
    assert FAKE_KEY not in r.text
    item1 = next(i for i in rep["items"] if i["id"] == 1)
    assert item1["status"] == "실패" and any("재발급" in n for n in rep["notices"])
    item14 = next(i for i in rep["items"] if i["id"] == 14)
    assert item14["status"] == "미점검" and "배포 주소" in item14["evidence"][0]


def test_validation_error_does_not_echo_input():
    r = client.post("/scan/code", json={"files": [{"path": "", "text": FAKE_KEY}]})
    assert r.status_code == 422 and FAKE_KEY not in r.text


def test_bad_code_input_400_without_content():
    r = client.post("/scan/code", json={"files": [{"path": "a.bin", "text": FAKE_KEY + "\x00"}]})
    assert r.status_code == 400 and FAKE_KEY not in r.text


def test_security_headers_and_no_stack_on_error(monkeypatch):
    r = client.get("/health")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    monkeypatch.setattr(api.report, "build", lambda *a: 1 / 0)
    c = TestClient(api.app, raise_server_exceptions=False)
    r = c.post("/scan/code", json={"files": [{"path": "a.py", "text": "x=1"}]})
    assert r.status_code == 500 and "Traceback" not in r.text and "ZeroDivision" not in r.text


def test_body_size_limit():
    r = client.post("/scan/code", content=b"x", headers={"content-length": str(api.MAX_BODY_BYTES + 1),
                                                         "content-type": "application/json"})
    assert r.status_code == 413

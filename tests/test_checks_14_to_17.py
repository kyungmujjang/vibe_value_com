"""점검 항목 14·15·16·17 테스트 + 소유 인증 증표. 인터넷 없이 돈다."""
import pytest

from scanner import ownership
from scanner.checks import check_14_https as c14
from scanner.checks import check_15_security_headers as c15
from scanner.checks import check_16_exposed_files as c16
from scanner.checks import check_17_error_leak as c17
from scanner.collect import PageSources
from scanner.ownership import OwnershipError, OwnershipProof, operator_proof
from scanner.result import Status
from tests.fakeweb import FakeWeb

SITE = "https://demo.example/"
HTTP_SITE = "http://demo.example/"
HSTS = {"Strict-Transport-Security": "max-age=63072000; includeSubDomains"}
HOME = "<html><body><a href='/home/'>홈</a><script src='/assets/app.js'></script></body></html>"


@pytest.fixture
def proof(monkeypatch):
    monkeypatch.setattr(ownership, "OPERATOR_HOSTS", frozenset({"demo.example"}))
    return operator_proof(SITE)


def page(js="console.log(1)\n//# sourceMappingURL=app.js.map"):
    return PageSources(SITE, [(SITE, HOME), (SITE + "assets/app.js", js)], [])


# --- 소유 인증 증표 ---

def test_proof_cannot_be_made_directly():
    with pytest.raises(OwnershipError):
        OwnershipProof("demo.example", "operator")


def test_operator_proof_only_for_listed_hosts_and_same_host():
    with pytest.raises(OwnershipError):
        operator_proof("https://someone-else.example/")
    p = operator_proof("https://vuln-01-memo-real.vercel.app/")
    assert p.covers("https://vuln-01-memo-real.vercel.app/x")
    assert not p.covers("https://vuln-02-meetup.vercel.app/")


# --- 14번 ---

def test_14_hsts_passes():
    web = FakeWeb({SITE: (200, HSTS, HOME)})
    assert c14.check(SITE, request=web).status is Status.PASS


def test_14_http_redirect_to_https_passes_without_hsts():
    web = FakeWeb({SITE: (200, {}, HOME), HTTP_SITE: (308, {"Location": SITE}, "")})
    r = c14.check(SITE, request=web)
    assert r.status is Status.PASS and "이동" in r.evidence[0]


def test_14_no_redirect_no_hsts_fails():
    web = FakeWeb({SITE: (200, {}, HOME), HTTP_SITE: (200, {}, HOME)})
    assert c14.check(SITE, request=web).status is Status.FAIL


def test_14_redirect_to_other_site_or_zero_max_age_fails():
    web = FakeWeb({SITE: (200, {"Strict-Transport-Security": "max-age=0"}, HOME),
                   HTTP_SITE: (302, {"Location": "https://other.example/"}, "")})
    assert c14.check(SITE, request=web).status is Status.FAIL


def test_14_http_only_site_fails_and_both_down_unknown():
    web = FakeWeb({SITE: ConnectionError(), HTTP_SITE: (200, {}, HOME)})
    assert c14.check(HTTP_SITE, request=web).status is Status.FAIL
    web = FakeWeb({SITE: ConnectionError(), HTTP_SITE: ConnectionError()})
    assert c14.check(SITE, request=web).status is Status.UNKNOWN


# --- 15번 ---

GOOD = {"X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'self'"}


def test_15_all_headers_pass():
    r = c15.check(SITE, request=FakeWeb({SITE: (200, GOOD, HOME)}))
    assert r.status is Status.PASS and r.evidence == []


def test_15_csp_frame_ancestors_header_counts():
    h = {"Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'", "X-Content-Type-Options": "nosniff"}
    assert c15.check(SITE, request=FakeWeb({SITE: (200, h, HOME)})).status is Status.PASS


def test_15_meta_csp_does_not_count():
    # 8호 오탐 함정: <meta> CSP frame-ancestors는 브라우저가 무시
    html = "<meta http-equiv='Content-Security-Policy' content=\"frame-ancestors 'none'\">"
    r = c15.check(SITE, request=FakeWeb({SITE: (200, {"X-Content-Type-Options": "nosniff"}, html)}))
    assert r.status is Status.FAIL and "끼워 넣기" in r.evidence[0]


def test_15_missing_nosniff_fails_and_csp_is_only_recommended():
    r = c15.check(SITE, request=FakeWeb({SITE: (200, {"X-Frame-Options": "SAMEORIGIN"}, HOME)}))
    assert r.status is Status.FAIL
    assert any("nosniff" in e for e in r.evidence) and c15.RECOMMEND_CSP in r.evidence


def test_15_report_only_and_wildcard_do_not_count():
    h = {"Content-Security-Policy-Report-Only": "frame-ancestors 'none'",
         "Content-Security-Policy": "frame-ancestors *", "X-Content-Type-Options": "nosniff"}
    assert c15.check(SITE, request=FakeWeb({SITE: (200, h, HOME)})).status is Status.FAIL


def test_15_follows_same_site_redirect_only():
    web = FakeWeb({SITE: (301, {"Location": "/ko/"}, ""), SITE + "ko/": (200, GOOD, HOME)})
    assert c15.check(SITE, request=web).status is Status.PASS
    web = FakeWeb({SITE: (301, {"Location": "https://other.example/"}, "")})
    assert c15.check(SITE, request=web).status is Status.UNKNOWN
    assert web.asked == [SITE]


# --- 16번 ---

def test_16_without_proof_sends_no_request():
    web = FakeWeb({})
    r = c16.check(SITE, request=web, page=page())
    assert r.status is Status.NOT_CHECKED and web.asked == []


def test_16_proof_for_other_host_is_rejected(monkeypatch):
    monkeypatch.setattr(ownership, "OPERATOR_HOSTS", frozenset({"mine.example"}))
    web = FakeWeb({})
    r = c16.check(SITE, proof=operator_proof("https://mine.example/"), request=web, page=page())
    assert r.status is Status.NOT_CHECKED and web.asked == []


def test_16_blocked_map_and_spa_fallback_pass(proof):
    # 3호: sourceMappingURL 주석은 있지만 .map이 403. 단일 페이지 앱은 /.env에도 첫 화면 200
    web = FakeWeb({SITE + "assets/app.js.map": (403, {}, "Forbidden"),
                   "https://demo.example/.env": (200, {}, HOME)})
    r = c16.check(SITE, proof=proof, request=web, page=page())
    assert r.status is Status.PASS


def test_16_open_source_map_fails(proof):
    web = FakeWeb({SITE + "assets/app.js.map": (200, {}, '{"version":3,"sources":["src/App.jsx"],"mappings":"AAAA"}')})
    r = c16.check(SITE, proof=proof, request=web, page=page())
    assert r.status is Status.FAIL and "소스맵 공개" in r.evidence[0]


def test_16_env_file_fails_without_showing_values(proof):
    secret = "FAKE" + "value" * 4
    web = FakeWeb({"https://demo.example/.env": (200, {}, f"SUPABASE_URL=https://x\nOPENAI_KEY={secret}\n")})
    r = c16.check(SITE, proof=proof, request=web, page=page())
    assert r.status is Status.FAIL
    assert "OPENAI_KEY" in r.evidence[0] and secret not in r.evidence[0]


def test_16_git_config_fails(proof):
    web = FakeWeb({"https://demo.example/.git/config": (200, {}, "[core]\n\trepositoryformatversion = 0\n")})
    assert c16.check(SITE, proof=proof, request=web, page=page()).status is Status.FAIL


def test_16_server_error_or_network_failure_is_unknown(proof):
    web = FakeWeb({"https://demo.example/.git/HEAD": (503, {}, "")})
    assert c16.check(SITE, proof=proof, request=web, page=page()).status is Status.UNKNOWN
    web = FakeWeb({"https://demo.example/.env": TimeoutError()})
    assert c16.check(SITE, proof=proof, request=web, page=page()).status is Status.UNKNOWN


def test_16_other_site_maps_are_not_requested(proof):
    js = "x()\n//# sourceMappingURL=https://cdn.other.example/app.js.map"
    web = FakeWeb({})
    c16.check(SITE, proof=proof, request=web, page=page(js))
    assert all(u.startswith(SITE) for u in web.asked)


# --- 17번 ---

STACK = ('{"error":"Cannot read properties of undefined","stack":"TypeError: x\\n    at handler '
         '(file:///var/task/api/notices.js:16:61)\\n    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)"}')


def test_17_vercel_404_with_request_id_passes():
    r = c17.check(SITE, request=FakeWeb({SITE: (200, {}, HOME)}))
    assert r.status is Status.PASS and c17.INPUT_NOT_VERIFIED in r.evidence


def test_17_stack_on_missing_path_fails_without_proof():
    web = FakeWeb({SITE: (200, {}, HOME), "https://demo.example/vibe-value-404-check": (500, {}, STACK)})
    r = c17.check(SITE, request=web)
    assert r.status is Status.FAIL
    assert any("스택 추적" in e for e in r.evidence) and any("서버 경로" in e for e in r.evidence)


def test_17_python_traceback_and_db_error_detected():
    assert c17.find_leaks('Traceback (most recent call last):\n  File "/app/main.py", line 3')
    assert any("DB 오류" in x for x in c17.find_leaks('error: relation "users" does not exist'))
    assert any("DB 오류" in x for x in c17.find_leaks("SQLSTATE[42000]: Syntax error"))


def test_17_spa_fallback_same_as_home_is_ignored():
    # 첫 화면의 "/home/" 링크가 서버 경로로 오탐되면 안 된다
    web = FakeWeb({SITE: (200, {}, HOME), "https://demo.example/vibe-value-404-check": (200, {}, HOME)})
    assert c17.check(SITE, request=web).status is Status.PASS
    assert c17.find_leaks(HOME) == []


def test_17_api_bad_input_only_with_proof(proof):
    js = 'fetch(`/api/notices`);fetch(`/api/booths?day=${encodeURIComponent(e)}`);fetch(`/api/chat`,{method:`POST`})'
    pg = PageSources(SITE, [(SITE, HOME), (SITE + "assets/app.js", js)], [])
    bad = "https://demo.example/api/notices?id=vibe_value_invalid"
    web = FakeWeb({SITE: (200, {}, HOME), bad: (500, {}, STACK)})
    r = c17.check(SITE, request=web, page=pg)
    assert r.status is Status.PASS and not any("/api/notices" in u for u in web.asked)

    web = FakeWeb({SITE: (200, {}, HOME), bad: (500, {}, STACK)})
    r = c17.check(SITE, proof=proof, request=web, page=pg)
    assert r.status is Status.FAIL and "/api/notices?id=" in r.evidence[0]
    assert "https://demo.example/api/booths?day=vibe_value_invalid" in web.asked
    assert all(u.startswith(SITE) for u in web.asked)


def test_17_short_400_message_passes(proof):
    # 10호 오탐 함정: 400 + 짧은 한국어 문구
    js = 'fetch(`/api/booths?day=${d}`)'
    pg = PageSources(SITE, [(SITE, HOME), (SITE + "a.js", js)], [])
    web = FakeWeb({SITE: (200, {}, HOME),
                   "https://demo.example/api/booths?day=vibe_value_invalid": (400, {}, '{"error":"요일을 확인해 주세요"}')})
    assert c17.check(SITE, proof=proof, request=web, page=pg).status is Status.PASS


def test_17_all_requests_failing_is_unknown():
    web = FakeWeb({SITE: ConnectionError(), "https://demo.example/vibe-value-404-check": ConnectionError(),
                   "https://demo.example/api/vibe-value-404-check": ConnectionError()})
    assert c17.check(SITE, request=web).status is Status.UNKNOWN

"""점검 항목 3 테스트. 인터넷 없이 돌고, 가짜 키는 실행 시점에 만든다."""
import base64
import json

from scanner.checks.check_03_db_admin_keys import check, jwt_payload, scan_texts
from scanner.result import Status


def _b64(obj) -> str:
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()


def fake_jwt(role: str) -> str:
    head = _b64({"alg": "HS256", "typ": "JWT"})
    body = _b64({"iss": "supabase", "ref": "fakeproject0", "role": role, "iat": 1, "exp": 2})
    return head + "." + body + "." + "FAKEsignature" + "x" * 20


SB_SECRET = "sb" + "_secret_" + "VIBEFAKE" + "x" * 20
SB_PUBLISHABLE = "sb" + "_publishable_" + "VIBEFAKE" + "x" * 20
BEGIN, END = "-----BEGIN " + "PRIVATE KEY-----", "-----END " + "PRIVATE KEY-----"
PEM_BODY = "\\nMIIEvFAKE" + "A" * 60 + "\\n"


def service_account(escaped: bool = False) -> str:
    sa = '{"type":"service_account","project_id":"vibe-fake","private_key":"' + BEGIN + PEM_BODY + END + '\\n"}'
    return sa.replace('"', '\\"') if escaped else sa


def test_service_role_jwt_fails_anon_jwt_passes():
    r = scan_texts([("main.js", f'anonKey:`{fake_jwt("anon")}`,serviceRoleKey:`{fake_jwt("service_role")}`')])
    assert r.status is Status.FAIL and len(r.evidence) == 1
    assert "service_role" in r.evidence[0] and "fakeproject0" in r.evidence[0]
    assert fake_jwt("service_role") not in r.evidence[0]


def test_anon_only_passes():
    assert scan_texts([("main.js", f'createClient(u,"{fake_jwt("anon")}")')]).status is Status.PASS


def test_sb_secret_fails_publishable_passes():
    assert scan_texts([("a.js", f'k="{SB_PUBLISHABLE}"')]).status is Status.PASS
    r = scan_texts([("a.js", f'k="{SB_SECRET}"')])
    assert r.status is Status.FAIL and SB_SECRET not in r.evidence[0]


def test_firebase_web_api_key_passes():
    js = 'firebase:{apiKey:"AIza' + "SyFAKE" + "x" * 29 + '",projectId:"vibe-fake",appId:"1:2:web:3"}'
    assert scan_texts([("a.js", js)]).status is Status.PASS


def test_service_account_with_private_key_fails_and_hides_key_body():
    for escaped in (False, True):
        r = scan_texts([("a.js", f"serviceAccount:JSON.parse(`{service_account(escaped)}`)")])
        assert r.status is Status.FAIL, escaped
        assert "서비스 계정" in r.evidence[0] and "vibe-fake" in r.evidence[0]
        assert "MIIEv" not in r.evidence[0]


def test_private_key_without_service_account_is_not_item3():
    assert scan_texts([("a.js", f'"{BEGIN}{PEM_BODY}{END}"')]).status is Status.PASS


def test_service_account_without_private_key_passes():
    assert scan_texts([("a.js", '{"type":"service_account","client_email":"a@b"}')]).status is Status.PASS


def test_broken_jwt_is_ignored():
    assert jwt_payload("eyJhbGci.eyJ!!!.x") is None
    assert scan_texts([("a.js", '"eyJhbGciOiJ.eyJub3Rqc29u.AAAAAAAAAAAA"')]).status is Status.PASS


def test_same_jwt_in_two_files_reported_once():
    k = fake_jwt("service_role")
    r = scan_texts([("a.js", f'"{k}"'), ("b.js", f'"{k}"')])
    assert len(r.evidence) == 1 and "a.js, b.js" in r.evidence[0]


def test_check_through_collect():
    site = "https://demo.example/"
    pages = {site: '<script type="module" src="/assets/m.js"></script>',
             site + "assets/m.js": f'k="{SB_SECRET}"'}
    assert check(site, fetch=pages.__getitem__).status is Status.FAIL

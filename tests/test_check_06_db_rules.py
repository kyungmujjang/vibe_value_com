"""점검 항목 6 테스트. 인터넷 없이 돌고, 가짜 키는 실행 시점에 만든다."""
import base64
import json

import pytest

from scanner import ownership
from scanner.checks import check_06_db_rules as c
from scanner.collect import PageSources
from scanner.http import Response
from scanner.ownership import operator_proof
from scanner.result import Status

SITE = "https://demo.example/"
REF = "abcdefghijklmnopqrst"
SB = f"https://{REF}.supabase.co"
PUB = "sb" + "_publishable_" + "VIBEFAKE" + "x" * 20
SECRET = "sb" + "_secret_" + "VIBEFAKE" + "x" * 20
FB_KEY = "AIza" + "SyVIBEFAKE" + "x" * 25


def jwt(role):
    b = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).rstrip(b"=").decode()  # noqa: E731
    return b({"alg": "HS256"}) + "." + b({"iss": "supabase", "ref": REF, "role": role}) + "." + "FAKEsig" + "x" * 20


@pytest.fixture
def proof(monkeypatch):
    monkeypatch.setattr(ownership, "OPERATOR_HOSTS", frozenset({"demo.example"}))
    return operator_proof(SITE)


class FakeDb:
    def __init__(self, routes):
        self.routes, self.asked = routes, []

    def __call__(self, url, headers):
        self.asked.append((url, dict(headers)))
        for prefix, r in self.routes.items():
            if url.startswith(prefix):
                if isinstance(r, Exception):
                    raise r
                return Response(url, r[0], {}, r[1])
        return Response(url, 404, {}, '{"code":"PGRST205"}')


def page(js):
    return PageSources(SITE, [(SITE, "<html></html>"), (SITE + "a.js", js)], [])


SUPABASE_JS = f'var ma=`{SB}`,ha=`{PUB}`,ba=fa(ma,ha);ba.from(`memos`).select(`*`);Array.from(`abc`);e.storage.from(`avatars`)'


def test_without_proof_no_request_and_no_collect():
    db = FakeDb({})
    r = c.check(SITE, db_get=db, page=page(SUPABASE_JS))
    assert r.status is Status.NOT_CHECKED and db.asked == []


def test_supabase_rows_returned_fails_without_printing_data(proof):
    db = FakeDb({f"{SB}/rest/v1/memos": (200, '[{"id":1,"content":"비밀 메모"}]')})
    r = c.check(SITE, proof=proof, page=page(SUPABASE_JS), db_get=db)
    assert r.status is Status.FAIL and "memos" in r.evidence[0]
    assert "비밀 메모" not in " ".join(r.evidence)
    url, headers = db.asked[0]
    assert "limit=1" in url and headers == {"apikey": PUB}
    assert [u for u, _ in db.asked] == [f"{SB}/rest/v1/memos?select=*&limit=1"]  # Array.from·storage.from은 표가 아님


def test_supabase_rls_denied_or_empty_passes(proof):
    for resp in [(401, '{"code":"42501","message":"permission denied"}'), (200, "[]")]:
        db = FakeDb({f"{SB}/rest/v1/memos": resp})
        assert c.check(SITE, proof=proof, page=page(SUPABASE_JS), db_get=db).status is Status.PASS


def test_admin_keys_are_never_used(proof):
    js = f'u="{SB}",a="{jwt("anon")}",s="{jwt("service_role")}",k="{SECRET}";c.from("memos")'
    db = FakeDb({f"{SB}/rest/v1/memos": (401, "{}")})
    c.check(SITE, proof=proof, page=page(js), db_get=db)
    _, headers = db.asked[0]
    assert headers["apikey"] == jwt("anon") and headers["Authorization"] == "Bearer " + jwt("anon")
    only_admin = f'u="{SB}",s="{jwt("service_role")}",k="{SECRET}";c.from("memos")'
    db = FakeDb({})
    r = c.check(SITE, proof=proof, page=page(only_admin), db_get=db)
    assert db.asked == [] and r.status is Status.NOT_APPLICABLE


MINIFIED_FS = (
    "function zu(e,t,...n){if(e=de(e),Ai(`collection`,`path`,t),e instanceof Pu){return 1}}"
    f"var D_=zu(Ti(Pa({{apiKey:`{FB_KEY}`,projectId:`lost-found-fake`,appId:`1:2:web:3`}})),`items`);"
)


def test_minified_firestore_collection_is_found_and_open_rules_fail(proof):
    t = c.find_targets([("a.js", MINIFIED_FS)])
    assert t.firestore["lost-found-fake"]["collections"] == ["items"]
    db = FakeDb({"https://firestore.googleapis.com/v1/projects/lost-found-fake/databases/(default)/documents/items":
                 (200, '{"documents":[{"name":"x","fields":{"what":{"stringValue":"지갑"}}}]}')})
    r = c.check(SITE, proof=proof, page=page(MINIFIED_FS), db_get=db)
    assert r.status is Status.FAIL and "items" in r.evidence[0] and "지갑" not in r.evidence[0]
    assert "pageSize=1" in db.asked[0][0]


def test_firestore_denied_passes_plain_collection_call(proof):
    js = f'const app=initializeApp({{apiKey:"{FB_KEY}",projectId:"p-fake"}});collection(db, "posts")'
    db = FakeDb({"https://firestore.googleapis.com/": (403, '{"error":{"status":"PERMISSION_DENIED"}}')})
    assert c.check(SITE, proof=proof, page=page(js), db_get=db).status is Status.PASS


def test_config_without_calls_is_not_applicable(proof):
    # 5호: 가짜 설정값만 있고 DB 호출 없음
    js = f'e={{supabase:{{url:`{SB}`,anonKey:`{jwt("anon")}`}},firebase:{{apiKey:`{FB_KEY}`,projectId:`x-fake`}}}}'
    db = FakeDb({})
    r = c.check(SITE, proof=proof, page=page(js), db_get=db)
    assert r.status is Status.NOT_APPLICABLE and db.asked == []


def test_no_db_is_not_applicable(proof):
    assert c.check(SITE, proof=proof, page=page("console.log(1)"), db_get=FakeDb({})).status is Status.NOT_APPLICABLE


def test_network_error_or_5xx_is_unknown_but_open_table_still_fails(proof):
    js = f'u=`{SB}`,k=`{PUB}`;a.from(`one`);a.from(`two`)'
    db = FakeDb({f"{SB}/rest/v1/one": ConnectionError()})
    assert c.check(SITE, proof=proof, page=page(js), db_get=db).status is Status.UNKNOWN
    db = FakeDb({f"{SB}/rest/v1/one": (503, ""), f"{SB}/rest/v1/two": (200, '[{"id":1}]')})
    assert c.check(SITE, proof=proof, page=page(js), db_get=db).status is Status.FAIL


def test_all_tables_missing_is_not_applicable(proof):
    js = f'u=`{SB}`,k=`{PUB}`;a.from(`gone`)'
    assert c.check(SITE, proof=proof, page=page(js), db_get=FakeDb({})).status is Status.NOT_APPLICABLE

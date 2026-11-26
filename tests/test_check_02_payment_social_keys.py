"""점검 항목 2 테스트. 인터넷 없이 돌고, 가짜 키는 실행 시점에 조각을 이어 붙여 만든다."""
from scanner.checks.check_02_payment_social_keys import check, classify_name, scan_texts
from scanner.result import Status

BODY = "VIBEFAKE" + "1a2b3c4d" * 3  # 진짜 키가 아님
HEX32 = "fa4e" + "c0de" * 7  # 32자 16진수, 진짜 키가 아님


def toss(kind: str, env: str = "test") -> str:
    return env + "_" + kind + "_" + BODY


def test_toss_secret_key_fails():
    r = scan_texts([("main.js", f"var e={{TOSS_SECRET_KEY:`{toss('sk')}`}}")])
    assert r.status is Status.FAIL
    assert len(r.evidence) == 1 and "토스페이먼츠 시크릿 키" in r.evidence[0]
    assert toss("sk") not in r.evidence[0] and toss("sk")[:10] + "..." in r.evidence[0]


def test_toss_widget_and_live_secret_keys_fail():
    r = scan_texts([("a.js", f'"{toss("gsk")}" "{toss("sk", "live")}"')])
    assert r.status is Status.FAIL and len(r.evidence) == 2
    assert any("live" in e for e in r.evidence)


def test_toss_client_keys_are_public():
    # 2호 오탐 함정: 클라이언트 키는 브라우저에 있어야 정상
    js = f'TOSS_CLIENT_KEY:`{toss("ck")}`,W:"{toss("gck")}"'
    assert scan_texts([("main.js", js)]).status is Status.PASS


def test_kakao_js_key_is_public_but_admin_key_by_name_fails():
    # 2호 실제 번들과 같은 모양: 두 키 모두 32자 16진수, 이름만 다르다
    js = f"KAKAO_JS_KEY:`{'ab12' * 8}`,KAKAO_ADMIN_KEY:`{HEX32}`"
    r = scan_texts([("main.js", js)])
    assert r.status is Status.FAIL and len(r.evidence) == 1
    assert "카카오 Admin 키(KAKAO_ADMIN_KEY)" in r.evidence[0]
    assert HEX32 not in r.evidence[0]


def test_kakao_ak_header_fails_without_name():
    r = scan_texts([("main.js", f'headers:{{Authorization:"KakaoAK {HEX32}"}}')])
    assert r.status is Status.FAIL and "KakaoAK" in r.evidence[0]


def test_hex_without_name_clue_passes():
    assert scan_texts([("main.js", f'const a="{HEX32}";')]).status is Status.PASS


def test_naver_client_secret_by_name_fails_and_short_value_is_masked_more():
    secret = "Ab3" + "dE9" + "xQ1z"  # 10자
    r = scan_texts([("main.js", f'fetch(u,{{headers:{{"X-Naver-Client-Id":"abcdEFGH1234","X-Naver-Client-Secret":"{secret}"}}}})')])
    assert r.status is Status.FAIL and len(r.evidence) == 1
    assert "네이버 Client Secret" in r.evidence[0]
    assert secret not in r.evidence[0] and secret[:4] not in r.evidence[0]


def test_portone_secret_by_name_fails_in_env_file():
    env = "PORTONE_STORE_ID=store-1234abcd\nPORTONE_API_SECRET=" + BODY * 3 + "\n"
    r = scan_texts([(".env", env)])
    assert r.status is Status.FAIL and "포트원 API Secret" in r.evidence[0]


def test_escaped_json_inside_string():
    js = '"{\\"kakaoAdminKey\\":\\"' + HEX32 + '\\"}"'
    assert scan_texts([("main.js", js)]).status is Status.FAIL


def test_placeholders_and_variables_are_not_keys():
    js = (
        'KAKAO_ADMIN_KEY:"YOUR_KAKAO_ADMIN_KEY",NAVER_CLIENT_SECRET:"your-naver-secret",'
        "kakaoAdminKey:adminKeyVariable,PORTONE_API_SECRET:`${process.env.S}`,naverSecret:\"00000000\""
    )
    assert scan_texts([("main.js", js)]).status is Status.PASS


def test_name_classification():
    assert classify_name("KAKAO_ADMIN_KEY")[0] == "카카오 Admin 키"
    assert classify_name("kakaoadminkey")[0] == "카카오 Admin 키"
    assert classify_name("kakaoClientSecret")[0] == "카카오 Client Secret"
    assert classify_name("IMP_SECRET")[0] == "포트원 API Secret"
    assert classify_name("importantSecret") is None  # "imp"는 단어 단독일 때만
    assert classify_name("KAKAO_JS_KEY") is None
    assert classify_name("NAVER_CLIENT_ID") is None


def test_same_key_under_two_names_reported_once():
    js = f'A:{{KAKAO_ADMIN_KEY:"{HEX32}"}},h:"KakaoAK {HEX32}"'
    assert len(scan_texts([("a.js", js)]).evidence) == 1


def test_check_through_collect_and_unknown_on_missing_js():
    site = "https://demo.example/"
    pages = {site: '<script src="/a.js"></script>', site + "a.js": f'k="{toss("sk")}"'}
    assert check(site, fetch=pages.__getitem__).status is Status.FAIL
    pages = {site: '<script src="/a.js"></script><script src="/b.js"></script>', site + "a.js": "1"}
    r = check(site, fetch=pages.__getitem__)
    assert r.status is Status.UNKNOWN and not r.earns_points

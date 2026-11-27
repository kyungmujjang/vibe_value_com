"""31번(결제는 받는데 사업자 정보 표시 없음) + 26번 세부(로그인 응답 console 출력). 인터넷 없이 돈다."""
import pytest
import requests

from scanner import quick
from scanner.checks import check_26_dev_settings as c26
from scanner.checks import check_31_business_info as c31
from scanner.code_input import from_directory, from_pasted
from scanner.collect import PageSources
from scanner.result import Status

SITE = "https://shop.example-app.kr/"
KO = "<p>우리 가게 상품을 둘러보세요. 결제는 안전하게 진행됩니다. 문의는 아래로 주세요.</p>"
TOSS = '<script src="https://js.tosspayments.com/v2/standard"></script>'
BIZ = "<footer>상호 바이브상점 | 대표 홍길동 | 사업자등록번호 123-45-67890 | 통신판매업 신고 제2025-서울강남-0001호</footer>"


def page(html, extra=()):
    p = PageSources(SITE)
    p.sources = [(SITE, html), *extra]
    return p


def no_net(u):
    raise requests.HTTPError("404")


def test_no_payment_is_not_applicable():
    assert c31.check(SITE, page=page(KO), fetch=no_net).status is Status.NOT_APPLICABLE


def test_payment_with_business_number_passes_and_notes_mail_order():
    r = c31.check(SITE, page=page(KO + TOSS + BIZ), fetch=no_net)
    assert r.status is Status.PASS and "토스페이먼츠" in r.evidence[0] and "통신판매업 신고번호도 보임" in r.evidence[2]


def test_business_number_without_mail_order_still_passes():
    r = c31.check(SITE, page=page(KO + TOSS + "<footer>사업자등록번호: 123-45-67890</footer>"), fetch=no_net)
    assert r.status is Status.PASS and "면제" in r.evidence[2]


def test_business_number_in_js_bundle_passes():
    js = ("https://shop.example-app.kr/assets/index.js", 'children:["사업자등록번호 842-88-00000 | 대표 김철수"]')
    assert c31.check(SITE, page=page(KO + TOSS, [js]), fetch=no_net).status is Status.PASS


def test_payment_without_business_info_fails():
    r = c31.check(SITE, page=page(KO + TOSS + "<footer>© 2026 바이브상점</footer>"), fetch=no_net)
    assert r.status is Status.FAIL and "전자상거래법" in r.evidence[-1]


def test_number_without_label_is_not_enough():
    r = c31.check(SITE, page=page(KO + TOSS + "<p>주문번호 123-45-67890</p>"), fetch=no_net)
    assert r.status is Status.FAIL


def test_linked_terms_page_counts():
    html = KO + '<script src="https://cdn.portone.io/v2/browser-sdk.js"></script><a href="/terms">이용약관</a>'
    seen = []

    def fetch(u):
        seen.append(u)
        if u == "https://shop.example-app.kr/terms":
            return "<dl><dt>사업자등록번호</dt><dd>123-45-67890</dd></dl>"
        raise requests.HTTPError("404")

    r = c31.check(SITE, page=page(html), fetch=fetch)
    assert r.status is Status.PASS and "약관·회사 정보 페이지" in r.evidence[1]
    assert seen[0] == "https://shop.example-app.kr/terms" and len(seen) <= c31.MAX_LINKED + 1


def test_spa_fallback_terms_path_and_same_as_home_ignored():
    html = KO + TOSS  # 링크를 실행 중에 만드는 앱 (liferedux 꼴)

    def fetch(u):
        if u.endswith("/terms/"):
            return html  # 단일 페이지 앱이 첫 화면을 돌려줌 → 무시
        if u.endswith("/privacy/"):
            return "<dt>사업자등록번호</dt><dd>123-45-67890</dd>"
        raise requests.HTTPError("404")

    assert c31.check(SITE, page=page(html), fetch=fetch).status is Status.PASS


def test_timeout_on_linked_page_is_unknown_not_fail():
    def fetch(u):
        raise TimeoutError("빠른 점검 시간")

    assert c31.check(SITE, page=page(KO + TOSS), fetch=fetch).status is Status.UNKNOWN


def test_other_site_links_not_followed():
    html = KO + TOSS + '<a href="https://other.example.com/terms">약관</a>'
    seen = []

    def fetch(u):
        seen.append(u)
        raise requests.HTTPError("404")

    c31.check(SITE, page=page(html), fetch=fetch)
    assert not any("other.example.com" in u for u in seen)


def test_english_only_site_not_applicable():
    r = c31.check(SITE, page=page("<p>Buy our stuff</p>" + '<script src="https://js.stripe.com/v3"></script>'), fetch=no_net)
    assert r.status is Status.NOT_APPLICABLE


def test_code_pasted_does_not_assert_absence_but_zip_does(tmp_path):
    files = [("pay.js", 'import { loadTossPayments } from "@tosspayments/tosspayments-sdk"; // 결제 화면 — 주문 상품을 결제합니다. 결제 완료 후 주문 내역으로 이동합니다')]
    assert c31.check_code(from_pasted(files)).status is Status.NOT_CHECKED
    (tmp_path / "pay.js").write_text(files[0][1], encoding="utf-8")
    assert c31.check_code(from_directory(tmp_path)).status is Status.FAIL


# --- 26번 세부: 로그인 응답 console 출력 ---

@pytest.mark.parametrize("js", [
    'console.log("🌐 API 로그인 응답:",s)',
    'console.log("[authApi] register 응답:",s)',
    "console.log(`[REGISTER] 회원가입 결과:`,r)",
    'console.debug("access token",t)',
    "console.log(accessToken)",
    "console.info(res.data.refresh_token,1)",
])
def test_console_auth_found(js):
    assert any("console에 출력" in e for e in c26.scan_sources([("https://a.kr/assets/index.js", js)]))


@pytest.mark.parametrize("js", [
    'console.log("✅ 프론트엔드 로그인 성공")',          # 변수 없음
    'console.error("❌ 로그인 실패:",E)',               # 오류 처리
    'console.log("✅ 새 세션 생성:",s)',                # 채팅 세션
    'console.log("상품 목록:",items)',
    'console.warn("token expired",t)',
])
def test_console_auth_not_found(js):
    assert c26.scan_sources([("https://a.kr/assets/index.js", js)]) == []


def test_console_evidence_capped_and_free_uses_same_rule():
    js = ";".join(f'console.log("로그인 응답 {i}:",r)' for i in range(6))
    ev = c26.scan_sources([("https://a.kr/assets/index.js", js)])
    assert len(ev) == c26.MAX_CONSOLE + 1 and ev[-1] == "그 밖에 console 출력 3곳"
    p = PageSources(SITE)
    p.sources = [(SITE, "<html></html>"), ("https://a.kr/assets/index.js", js)]
    assert quick._check_26(p).status is Status.FAIL

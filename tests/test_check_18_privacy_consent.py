"""점검 항목 18 테스트. 브라우저 테스트는 이 컴퓨터 안의 시험 서버만 쓰고, 아무것도 입력·제출하지 않는다."""
import pytest

from scanner.checks import check_18_privacy_consent as c
from scanner.checks.check_18_privacy_consent import Field, FormScan
from scanner.result import Status
from tests.test_collect import _serve, needs_browser


@pytest.mark.parametrize("f,kind", [
    (Field("email"), "이메일"), (Field("tel"), "전화번호"), (Field("password"), "비밀번호"),
    (Field("text", label="이름"), "이름"), (Field("text", label="[필수] 성명"), "이름"),
    (Field("text", label="신청자 이름"), "이름"), (Field("text", label="연락처"), "전화번호"),
    (Field("text", name="phone"), "전화번호"), (Field("text", autocomplete="email"), "이메일"),
    (Field("text", label="Your name"), "이름"),
])
def test_personal_fields(f, kind):
    assert c.pi_kind(f) == kind


@pytest.mark.parametrize("f", [
    Field("text", label="책 이름"), Field("text", label="부스 이름"), Field("text", label="책 제목"),
    Field("text", label="메모를 입력하세요"), Field("text", label="주운 장소"), Field("textarea", label="질문"),
    Field("checkbox", label="이메일 수신 동의"), Field("hidden", name="email"), Field("text", name="title"),
])
def test_non_personal_fields(f):
    assert c.pi_kind(f) is None


def test_no_personal_field_is_not_applicable():
    r = c.judge(FormScan(200, [Field("text", label="메모")], [], "한줄 메모장"))
    assert r.status is Status.NOT_APPLICABLE and not r.status.in_denominator


def test_personal_field_without_policy_or_consent_fails():
    # 2호: 이름·이메일·휴대폰 폼만 있음
    s = FormScan(200, [Field("text", label="이름"), Field("email"), Field("tel")], ["가입하기"], "우리동네 모임 가입\n가입하기")
    r = c.judge(s)
    assert r.status is Status.FAIL and "이름·이메일·전화번호" in r.evidence[0]


def test_policy_button_counts_like_link():
    # 8호·맞후임: 처리방침이 <a>가 아니라 버튼, 제목 "개인정보 처리 안내"
    s = FormScan(200, [Field("email")], ["신청하기", "개인정보 처리 안내 전문 보기"], "출사 신청")
    assert c.judge(s).status is Status.PASS


def test_consent_wording_counts():
    s = FormScan(200, [Field("email")], ["구독"], "[필수] 개인정보 수집·이용에 동의합니다.")
    assert c.judge(s).status is Status.PASS


def test_consent_word_alone_or_policy_word_far_from_consent_is_not_enough():
    s = FormScan(200, [Field("email")], ["구독"], "약관에 동의합니다.\n(개인정보는 소중합니다)")
    assert c.judge(s).status is Status.FAIL


def test_page_not_opening_or_browser_failure_is_unknown():
    assert c.judge(FormScan(500)).status is Status.UNKNOWN

    def broken(url):
        raise RuntimeError
    assert c.check("https://demo.example/", scan=broken).status is Status.UNKNOWN


PAGES = {
    "bad.html": "<form><label>이름 <input name=n></label><label>이메일 <input type=email></label><button>가입</button></form>",
    "ok.html": "<form><label>휴대폰 <input name=p></label><button>신청</button></form>"
               "<button onclick=\"d.showModal()\">개인정보 처리 안내</button><dialog id=d>시행일 2026-11-01</dialog>",
    "spa.html": "<div id=app></div><script>document.getElementById('app').innerHTML="
                "'<label>비밀번호 <input type=password></label>'</script>",
    "na.html": "<label>책 이름 <input name=book></label><textarea aria-label=질문></textarea>",
}


@pytest.fixture
def site(tmp_path):
    for name, body in PAGES.items():
        (tmp_path / name).write_text(f"<!doctype html><html lang=ko><head><meta charset=utf-8></head><body>{body}</body></html>",
                                     encoding="utf-8")
    srv, base = _serve(tmp_path)
    yield base
    srv.shutdown()


@needs_browser
def test_real_browser(site):
    assert c.check(site + "bad.html").status is Status.FAIL
    assert c.check(site + "ok.html").status is Status.PASS
    assert c.check(site + "spa.html").status is Status.FAIL  # JS가 그린 폼도 본다
    assert c.check(site + "na.html").status is Status.NOT_APPLICABLE

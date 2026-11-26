"""점검 항목 26 테스트. 인터넷 없이 돌고, 가짜 키는 실행 시점에 조각을 이어 붙여 만든다."""
import pytest

from scanner.checks import check_26_dev_settings as c
from scanner.collect import PageSources
from scanner.result import Status

SITE = "https://demo.example/"
BODY = "VIBEFAKE" + "1a2b" * 5


def page(js="console.log(1)", html="<html><script src='/a.js'></script></html>", problems=()):
    return PageSources(SITE, [(SITE, html), (SITE + "a.js", js)], list(problems))


def run(js="console.log(1)", text="정상 화면", **kw):
    return c.check(SITE, page=page(js, **kw), render=lambda u: text)


@pytest.mark.parametrize("key", [
    "test" + "_ck_" + BODY, "test" + "_gck_" + BODY, "test" + "_sk_" + BODY,
    "pk" + "_test_" + BODY, "sk" + "_test_" + BODY, "TC0" + "ONETIME",
])
def test_payment_test_keys_fail_and_are_masked(key):
    r = run(f'const k="{key}";')
    assert r.status is Status.FAIL
    assert key not in " ".join(r.evidence)


def test_live_keys_are_not_test_mode():
    assert run(f'k="live_ck_{BODY}",p="pk_live_{BODY}"').status is Status.PASS


@pytest.mark.parametrize("js", [
    "Download the React DevTools for a better development experience",
    "You are running Vue in development mode.",
    "[HMR] Waiting for update signal from WDS...",
])
def test_dev_build_traces_fail(js):
    r = run(js)
    assert r.status is Status.FAIL and "개발용 빌드" in r.evidence[0]


def test_vite_dev_client_in_html_fails():
    r = c.check(SITE, page=page(html='<script type="module" src="/@vite/client"></script>'), render=lambda u: "")
    assert r.status is Status.FAIL and "Vite" in r.evidence[0]


@pytest.mark.parametrize("text", ["연동 설정 4/4 · 결제 테스트 모드", "디버그 모드 켜짐", "Debug mode: ON"])
def test_debug_text_on_screen_fails(text):
    assert run(text=text).status is Status.FAIL


@pytest.mark.parametrize("text", ["DB 설정: Supabase (서울)", "모드 선택", "시험 기간 공지", "debugging 팁 모음"])
def test_normal_text_passes(text):
    # 5호 함정: 화면 하단 DB 설정 표시는 디버그 모드가 아님
    assert run(text=text).status is Status.PASS


def test_reasoning_tag_subcheck_is_marked_not_checked():
    assert c.REASONING_NOT_CHECKED in run().evidence


def test_collect_problem_without_finding_is_unknown_with_finding_is_fail():
    assert run(problems=["JS 수집 실패: b.js"]).status is Status.UNKNOWN
    assert run(js=f'k="test_ck_{BODY}"', problems=["JS 수집 실패: b.js"]).status is Status.FAIL


def test_render_failure_is_unknown():
    def broken(u):
        raise RuntimeError("HTTP 500")
    assert c.check(SITE, page=page(), render=broken).status is Status.UNKNOWN

"""배포 주소(①) 점검 전체 흐름. 빠른 항목부터 결과를 내보낸다 (`on_result`).

1. 헤더·경로 요청 항목 (14·15·17·24) — 몇 초
2. 키 수집 브라우저 1번 (`collect`) → 1·2·3번, 그리고 능동 항목 6·16 (증표 없으면 미점검)
3. 화면 점검 브라우저 1번 (`browser_session`, 약 39초) → 7·18·23·25·26·27·28
- 증표(`proof`)는 API가 만들지 않는다 (소유 인증은 6단계). 그래서 서비스에서는 6·10·16번과 17번 세부, 26번 생각 과정 태그 세부가 미점검이다.
"""
from __future__ import annotations

from typing import Callable, Optional

from scanner.browser_session import run_session
from scanner.checks import (
    check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys, check_06_db_rules, check_07_admin_no_auth,
    check_10_chatbot_leak,
    check_14_https, check_15_security_headers, check_16_exposed_files, check_17_error_leak, check_18_privacy_consent,
    check_23_mobile, check_24_title_og, check_25_unfinished, check_26_dev_settings, check_27_request_flood,
    check_29_data_destinations, check_31_business_info,
    check_28_button_visibility,
)
from scanner import grades
from scanner.collect import collect, default_fetch
from scanner.http import default_request
from scanner.ownership import OwnershipProof
from scanner.result import CheckResult, Status

OnResult = Callable[[CheckResult], None]


def _safe(item_id: int, fn) -> CheckResult:
    try:
        return fn()
    except Exception as e:  # 한 항목의 예외가 전체를 멈추지 않게. 내부 정보는 내보내지 않는다.
        return CheckResult(item_id, Status.UNKNOWN, [f"점검 중 오류 ({type(e).__name__})"])


def scan_url(url: str, proof: Optional[OwnershipProof] = None, on_result: Optional[OnResult] = None,
             extras: Optional[dict] = None) -> list[CheckResult]:
    """extras(넘기면 채움, 2026-12-01 등급 묶음용): "web" = 웹 기본 보안 사실(요청 2번), "html" = 첫 화면 HTML, "policy" = 처리방침 내용 묶음."""
    out: list[CheckResult] = []
    extras = extras if extras is not None else {}

    def emit(r: CheckResult) -> None:
        out.append(r)
        if on_result:
            on_result(r)

    for mod in (check_14_https, check_15_security_headers, check_24_title_og):
        emit(_safe(mod.ITEM_ID, lambda m=mod: m.check(url)))
    emit(_safe(17, lambda: check_17_error_leak.check(url, proof=proof)))

    try:
        extras["web"] = grades.web_facts(url, default_request)
    except Exception:
        pass
    page = collect(url)
    extras["html"] = dict(page.sources).get(url, "")
    try:
        extras["policy"] = grades.policy_group(url, page.sources, default_fetch)
    except Exception:
        extras["policy"] = None
    for mod in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys):
        emit(_safe(mod.ITEM_ID, lambda m=mod: m.check(url, page=page)))
    emit(_safe(6, lambda: check_06_db_rules.check(url, proof=proof, page=page)))
    emit(_safe(16, lambda: check_16_exposed_files.check(url, proof=proof, page=page)))
    try:  # 10번 질문 3개 (증표 없으면 요청 0개). 답변은 26번이 재사용한다.
        chat_probe = check_10_chatbot_leak.probe(url, proof=proof, page=page)
    except Exception:
        chat_probe = None
    emit(_safe(10, lambda: check_10_chatbot_leak.check(url, chat_probe=chat_probe) if chat_probe is not None
               else CheckResult(10, Status.UNKNOWN, ["챗봇 점검 중 오류"])))

    session = run_session(url)
    for mod in (check_07_admin_no_auth, check_18_privacy_consent, check_23_mobile, check_25_unfinished,
                check_27_request_flood, check_28_button_visibility):
        emit(_safe(mod.ITEM_ID, lambda m=mod: m.check(url, session=session)))
    emit(_safe(26, lambda: check_26_dev_settings.check(url, page=page, session=session, chat_probe=chat_probe)))
    emit(_safe(31, lambda: check_31_business_info.check(url, page=page)))  # 무료와 같은 함수 (약관·회사 페이지 GET 최대 4번)
    emit(_safe(29, lambda: check_29_data_destinations.check_url(url, session=session)))  # 정보 항목 (점수 없음)
    return out

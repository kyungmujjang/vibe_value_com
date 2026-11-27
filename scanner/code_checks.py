"""코드 입력(④·⑤)에 돌리는 항목 모음.

- 규칙 항목(LLM 없음): 1~4·8·12·13·19·21·30·31번, ⑤ 저장소 전체일 때만 20·22번(④ 붙여넣기는 미점검).
- AI(LLM) 항목: 5·9·11번 (`scanner.llm`) — **유료 정밀 점검만** (2026-11-26 재결정, 회원 무료 LLM은 폐기). `paid`가 아니거나 LLM 문맥이 없으면 미점검.
- 화면 HTML 파일이 있으면 23·24번을 글자로 (`quick.html_results`, 무료와 같은 함수).
"""
from __future__ import annotations

from scanner.checks import (
    check_01_api_keys,
    check_02_payment_social_keys,
    check_03_db_admin_keys,
    check_04_secret_files,
    check_08_excess_permissions,
    check_12_packages,
    check_13_lockfile,
    check_19_personal_info_in_code,
    check_20_readme,
    check_21_portability,
    check_22_license,
    check_29_data_destinations,
    check_30_swallowed_errors,
    check_31_business_info,
)
from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

KEY_CHECKS = (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys)
CODE_CHECKS = (check_04_secret_files, check_08_excess_permissions, check_12_packages, check_13_lockfile, check_19_personal_info_in_code, check_20_readme, check_21_portability,
               check_22_license, check_29_data_destinations, check_30_swallowed_errors)


PAID_ONLY = "규칙이 찾은 코드 조각을 AI로 판정하는 항목 — 유료 정밀 점검에서 판정"


def run(code: CodeInput, paid: bool = False, llm=None, **kw) -> list[CheckResult]:
    """키 항목은 lockfile을 뺀 글자로 `scan_texts`를 돌린다. 키가 나오면 "지금 바로 재발급하세요"는 리포트 단계에서 붙인다."""
    results = [mod.scan_texts(code.sources()) for mod in KEY_CHECKS]
    for mod in CODE_CHECKS:
        if mod is check_12_packages and "http_json" in kw:
            results.append(mod.check(code, http_json=kw["http_json"]))
        else:
            results.append(mod.check(code))
    from scanner.quick import html_results  # 화면 HTML 파일의 23·24 (무료와 같은 함수)

    results.append(check_31_business_info.check_code(code))  # 무료와 같은 함수
    results += html_results(code)
    if paid and llm is not None:
        from scanner.llm.judge import judge_all

        results += judge_all(code, llm)
    else:
        results += [CheckResult(i, Status.NOT_CHECKED, [PAID_ONLY]) for i in (5, 9, 11)]
    return results

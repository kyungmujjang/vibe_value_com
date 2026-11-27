"""코드 입력(④·⑤)에 돌리는 항목 모음.

- 비회원도 받는 규칙 항목(LLM 없음): 1~3·8·12·13·19·21번, ⑤ 저장소 전체일 때만 20·22번(④ 붙여넣기는 미점검).
- 회원만 받는 LLM 항목: 5·9·11번 (`scanner.llm`). 비회원이거나 LLM 문맥이 없으면 미점검 + "회원은 점검" 안내.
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
    check_30_swallowed_errors,
)
from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

KEY_CHECKS = (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys)
CODE_CHECKS = (check_04_secret_files, check_08_excess_permissions, check_12_packages, check_13_lockfile, check_19_personal_info_in_code, check_20_readme, check_21_portability,
               check_22_license, check_30_swallowed_errors)


MEMBER_ONLY = "회원 점검 항목 (규칙이 찾은 코드 조각을 LLM으로 판정) — GitHub 로그인 회원은 점검"


def run(code: CodeInput, member: bool = False, llm=None, **kw) -> list[CheckResult]:
    """키 항목은 lockfile을 뺀 글자로 `scan_texts`를 돌린다. 키가 나오면 "지금 바로 재발급하세요"는 리포트 단계에서 붙인다."""
    results = [mod.scan_texts(code.sources()) for mod in KEY_CHECKS]
    for mod in CODE_CHECKS:
        if mod is check_12_packages and "http_json" in kw:
            results.append(mod.check(code, http_json=kw["http_json"]))
        else:
            results.append(mod.check(code))
    from scanner.quick import html_results  # 화면 HTML 파일의 23·24 (무료와 같은 함수)

    results += html_results(code)
    if member and llm is not None:
        from scanner.llm.judge import judge_all

        results += judge_all(code, llm)
    else:
        results += [CheckResult(i, Status.NOT_CHECKED, [MEMBER_ONLY]) for i in (5, 9, 11)]
    return results

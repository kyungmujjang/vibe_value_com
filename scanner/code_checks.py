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

        ai = {r.item_id: r for r in judge_all(code, llm)}
    else:
        ai = {i: CheckResult(i, Status.NOT_CHECKED, [PAID_ONLY]) for i in (5, 9, 11)}
    # 5·9·11번은 무료의 "규칙으로 확실한 경우" 판정과 합침 (2026-12-01): 무료에서 찾은 문제는 유료에서도 반드시 찾고(LLM이 없거나
    # 예산이 다 차도), 규칙 실패는 LLM이 뒤집지 못함. AI 호출이 없으면(5) 해당 없음, 삭제 코드가 없으면(11) 통과도 규칙 그대로.
    from scanner.quick import _check_05_lite, _check_09_lite, _check_11_lite
    ai[5] = merge_rule_llm(_check_05_lite(code), ai[5])
    ai[9] = merge_rule_llm(_check_09_lite(code), ai[9])
    ai[11] = merge_rule_llm(_check_11_lite(code), ai[11])
    return results + [ai[i] for i in (5, 9, 11)]


def merge_rule_llm(rule: CheckResult, llm: CheckResult) -> CheckResult:
    """규칙 판정 + LLM 판정 → 하나. 규칙 실패가 이김, 규칙이 확정(해당 없음·통과)이고 LLM이 실패가 아니면 규칙,
    그 밖엔 LLM이 판정했으면 LLM, LLM도 못 했으면 규칙 결과(미점검·이유)."""
    if rule.status is Status.FAIL:
        extra = [e for e in llm.evidence if e] if llm.status is Status.FAIL else []
        return CheckResult(rule.item_id, Status.FAIL, list(rule.evidence) + extra)
    if llm.status is Status.FAIL:
        return llm
    if rule.status in (Status.NOT_APPLICABLE, Status.PASS):
        return rule
    if llm.status in (Status.PASS, Status.NOT_APPLICABLE):
        return llm
    return rule if llm.status is Status.NOT_CHECKED else llm

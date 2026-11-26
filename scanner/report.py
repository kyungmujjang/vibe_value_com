"""점검 결과 → 점수 카드용 결과 (API가 돌려주는 모양).

- 28개 항목을 모두 채운다. 결과가 없는 항목은 미점검 + 이유 (점검 범위를 숨기지 않기 위해).
- 점수 3개(주: 혼자 쓰기 안전도 / 부가: 공유 보안·완성도, 2026-11-26) + 점검 범위 + 치명 실패 목록. 보증 표현("안전")은 쓰지 않는다: 문제가 없으면 "발견된 문제 없음".
- 키(1~3번)가 발견되면 재발급 안내를 붙인다.
"""
from __future__ import annotations

from typing import Iterable

from scanner.items import describe, not_checked_reason
from scanner.result import CheckResult, Status
from scanner.scoring import ALL_ITEMS, Score, quality_score, share_security_score, solo_score

REISSUE = "노출된 키는 이미 남이 봤을 수 있습니다. 지금 바로 재발급(폐기 후 새로 발급)하세요."


def _score(s: Score) -> dict:
    return {
        "value": None if s.value is None else round(s.value),
        "checked": s.checked, "total": s.total, "not_applicable": s.not_applicable, "not_checked": s.not_checked,
        "critical_failures": list(s.critical_failures),
        "label": s.label("").strip(),
    }


def build(results: Iterable[CheckResult], mode: str) -> dict:
    by_id = {r.item_id: r for r in results}
    full = [by_id.get(i) or CheckResult(i, Status.NOT_CHECKED, [not_checked_reason(i, mode)]) for i in ALL_ITEMS]
    items = []
    for r in full:
        d = describe(r.item_id)
        d.update(status=r.status.value, evidence=list(r.evidence))
        items.append(d)
    solo, share_sec, quality = solo_score(full), share_security_score(full), quality_score(full)
    problems = [r.item_id for r in full if r.status is Status.FAIL]
    notices = []
    if any(by_id.get(i) and by_id[i].status is Status.FAIL for i in (1, 2, 3)):
        notices.append(REISSUE)
    return {
        "mode": mode,
        # 주 점수 = 혼자 쓰기 안전도. 공유 보안·완성도는 "공유할 계획이면" 보는 부가 점수 (2026-11-26)
        "scores": {"solo": _score(solo), "share_security": _score(share_sec), "quality": _score(quality)},
        "critical_problem": bool(solo.critical_failures or share_sec.critical_failures),
        "summary": f"발견된 문제 {len(problems)}개" if problems else "발견된 문제 없음 (점검 범위 안에서)",
        "notices": notices,
        "items": items,
    }

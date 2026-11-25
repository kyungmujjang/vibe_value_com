"""점수 계산: CLAUDE.md "점검 항목" 표의 심각도·혼자/공유 구분을 그대로 옮긴 것.

점수 = 통과 항목 배점 합 ÷ (통과·실패·확인 불가 항목 배점 합) × 100.
해당 없음·미점검은 분모에서 빼고, 대신 점검 범위를 함께 돌려준다 (점수만 보여 주면 적게 점검한 쪽이 부풀려 보임).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from scanner.result import CheckResult, Status

SEVERITY_POINTS = {"치명": 10, "높음": 6, "중간": 3, "낮음": 1}

# 항목 번호 → 심각도 (2026-11-25 확정)
SEVERITY = {
    **{i: "치명" for i in (1, 2, 3, 6, 7)},
    **{i: "높음" for i in (4, 5, 9, 10, 16, 17, 18)},
    **{i: "중간" for i in (8, 11, 12, 14, 15, 19, 26, 27)},
    **{i: "낮음" for i in (13, 20, 21, 22, 23, 24, 25, 28)},
}
ALL_ITEMS = tuple(range(1, 29))
SOLO_ITEMS = (1, 2, 3, 4, 5, 8, 11, 12, 13, 27)  # "혼자 쓰기 안전도"에 들어가는 항목
SHARE_ITEMS = ALL_ITEMS                          # "공유 적합도"는 전체

assert set(SEVERITY) == set(ALL_ITEMS), "모든 항목에 심각도가 있어야 한다"


@dataclass(frozen=True)
class Score:
    value: float | None  # 0~100. 분모가 0이면 None (점검한 항목이 없음)
    checked: int         # 통과·실패·확인 불가 (실제로 판정한 항목 수)
    total: int           # 이 점수에 속한 전체 항목 수
    not_applicable: int
    not_checked: int

    def label(self, name: str) -> str:
        shown = "점수 없음" if self.value is None else f"{round(self.value)}점"
        return f"{name} {shown} ({self.total}개 중 {self.checked}개 점검)"


def compute(results: Iterable[CheckResult], items: Iterable[int]) -> Score:
    items = tuple(items)
    by_id = {r.item_id: r.status for r in results}
    earned = possible = 0
    checked = na = nc = 0
    for i in items:
        status = by_id.get(i, Status.NOT_CHECKED)  # 결과가 없는 항목은 미점검
        if status is Status.NOT_APPLICABLE:
            na += 1
            continue
        if status is Status.NOT_CHECKED:
            nc += 1
            continue
        checked += 1
        pts = SEVERITY_POINTS[SEVERITY[i]]
        possible += pts
        if status is Status.PASS:
            earned += pts
    value = None if possible == 0 else earned / possible * 100
    return Score(value, checked, len(items), na, nc)


def solo_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), SOLO_ITEMS)


def share_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), SHARE_ITEMS)

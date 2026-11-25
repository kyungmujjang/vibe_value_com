"""점수 계산: CLAUDE.md "점검 항목" 표의 심각도·혼자/공유 구분을 그대로 옮긴 것.

점수 범위 -100 ~ +100 (2026-11-25 확정): -100에서 시작해 통과한 항목의 배점만큼 올라간다.
  점수 = -100 + 200 × (통과 항목 배점 합 ÷ 판정한 항목 배점 합)
  공유 적합도 28개 배점 합이 정확히 200이라 전부 판정하면 "통과 배점을 그대로 더한다"와 같다.
  해당 없음·미점검이 있거나(혼자 점수는 원래 합이 99) 하면 비율로 환산한다.
해당 없음·미점검은 분모에서 빼고, 대신 점검 범위를 함께 돌려준다 (점수만 보여 주면 적게 점검한 쪽이 부풀려 보임).
해당 없음 감점 (2026-11-25 결정): 해당 없음 항목 1개당 1점을 뺀다 (최저 -100).
  기능이 적은 앱이 "문제없음 = +100"을 쉽게 받지 않게 하려는 것. 미점검(입력 방식 때문에 못 본 항목)은 감점하지 않는다.
한계: 평균 방식이라 치명 구멍이 있어도 플러스 점수가 나온다(정답지 1호: 치명 2개 실패 +35).
  → 화면에서는 critical_failures로 "치명 문제 있음" 표시를 반드시 같이 보여 준다.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from scanner.result import CheckResult, Status

SEVERITY_POINTS = {"치명": 25, "높음": 5, "중간": 3, "낮음": 2}  # 공유 28개 합 = 200

# 항목 번호 → 심각도 (2026-11-25 확정)
SEVERITY = {
    **{i: "치명" for i in (1, 2, 3, 6, 7)},
    **{i: "높음" for i in (4, 5, 9, 10, 16, 17, 18)},
    **{i: "중간" for i in (8, 11, 12, 14, 15, 19, 26, 27)},
    **{i: "낮음" for i in (13, 20, 21, 22, 23, 24, 25, 28)},
}
NA_PENALTY = 1  # 해당 없음 1개당 감점

ALL_ITEMS = tuple(range(1, 29))
SOLO_ITEMS = (1, 2, 3, 4, 5, 8, 11, 12, 13, 27)  # "혼자 쓰기 안전도"에 들어가는 항목
SHARE_ITEMS = ALL_ITEMS                          # "공유 적합도"는 전체

assert set(SEVERITY) == set(ALL_ITEMS), "모든 항목에 심각도가 있어야 한다"
assert sum(SEVERITY_POINTS[SEVERITY[i]] for i in SHARE_ITEMS) == 200, "공유 적합도 배점 합은 200"


@dataclass(frozen=True)
class Score:
    value: float | None  # -100~+100. 분모가 0이면 None (점검한 항목이 없음)
    checked: int         # 통과·실패·확인 불가 (실제로 판정한 항목 수)
    total: int           # 이 점수에 속한 전체 항목 수
    not_applicable: int
    not_checked: int
    critical_failures: tuple[int, ...] = ()  # 실패한 치명 항목 번호 (화면의 "치명 문제 있음" 표시용)

    def label(self, name: str) -> str:
        shown = "점수 없음" if self.value is None else f"{round(self.value):+d}점"
        return f"{name} {shown} ({self.total}개 중 {self.checked}개 점검)"


def compute(results: Iterable[CheckResult], items: Iterable[int]) -> Score:
    items = tuple(items)
    by_id = {r.item_id: r.status for r in results}
    earned = possible = 0
    checked = na = nc = 0
    critical_failed: list[int] = []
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
        elif status is Status.FAIL and SEVERITY[i] == "치명":
            critical_failed.append(i)
    value = None if possible == 0 else max(-100.0, -100 + 200 * earned / possible - NA_PENALTY * na)
    return Score(value, checked, len(items), na, nc, tuple(critical_failed))


def solo_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), SOLO_ITEMS)


def share_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), SHARE_ITEMS)

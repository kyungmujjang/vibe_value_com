"""점수 계산: CLAUDE.md "점검 항목" 표의 심각도·분야를 그대로 옮긴 것.

점수 두 개 (2026-11-26 재결정 — "무엇을 보나"로 나눔. 전에는 혼자 쓰기 안전도·공유 적합도였는데 공유 점수에 보안과 완성도가 섞여
  "+93"이 보안 문제 때문인지 디자인 문제 때문인지 알 수 없었음, 맞후임 실점검):
  - 보안 점수 (`SECURITY_ITEMS`, 21개): 비밀값·비용, 데이터·권한, 안전한 실행, 웹 배포, 개인정보·법, 개발 설정, 요청 폭주 (1~19·26·27번).
  - 완성도 점수 (`QUALITY_ITEMS`, 7개): 설명서·다른 PC 실행·라이선스·모바일·공유 미리보기·미완성 흔적·버튼 (20~25·28번).
  - "혼자만 써도 해당" 표시 (`SOLO_ITEMS`, 10개, 모두 보안 쪽): 점수가 아니라 항목 표시 + 요약(`solo_summary`).
점수 범위 -100 ~ +100 (2026-11-25 확정): -100에서 시작해 통과한 항목의 배점만큼 올라간다.
  점수 = -100 + 200 × (통과 항목 배점 합 ÷ 판정한 항목 배점 합). 해당 없음·미점검은 분모에서 뺀다 (비율로 환산).
해당 없음·미점검은 분모에서 빼고, 대신 점검 범위를 함께 돌려준다 (점수만 보여 주면 적게 점검한 쪽이 부풀려 보임).
해당 없음 감점 (2026-11-25 결정): 해당 없음 항목 1개당 1점을 뺀다 (최저 -100).
  기능이 적은 앱이 "문제없음 = +100"을 쉽게 받지 않게 하려는 것. 미점검(입력 방식 때문에 못 본 항목)은 감점하지 않는다.
한계: 평균 방식이라 치명 구멍이 있어도 플러스 점수가 나온다 (치명 항목은 모두 보안 점수 쪽).
  → 화면에서는 critical_failures로 "치명 문제 있음" 표시를 반드시 같이 보여 준다.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from scanner.result import CheckResult, Status

SEVERITY_POINTS = {"치명": 25, "높음": 5, "중간": 3, "낮음": 2}  # 28개 합 = 200

# 항목 번호 → 심각도 (2026-11-25 확정)
SEVERITY = {
    **{i: "치명" for i in (1, 2, 3, 6, 7)},
    **{i: "높음" for i in (4, 5, 9, 10, 16, 17, 18)},
    **{i: "중간" for i in (8, 11, 12, 14, 15, 19, 26, 27)},
    **{i: "낮음" for i in (13, 20, 21, 22, 23, 24, 25, 28)},
}
NA_PENALTY = 1  # 해당 없음 1개당 감점

ALL_ITEMS = tuple(range(1, 29))
SECURITY_ITEMS = tuple(range(1, 20)) + (26, 27)   # 보안 점수
QUALITY_ITEMS = (20, 21, 22, 23, 24, 25, 28)      # 완성도 점수
SOLO_ITEMS = (1, 2, 3, 4, 5, 8, 11, 12, 13, 27)   # 혼자만 써도 해당 (표시용, 점수 아님)

assert set(SEVERITY) == set(ALL_ITEMS), "모든 항목에 심각도가 있어야 한다"
assert sorted(SECURITY_ITEMS + QUALITY_ITEMS) == list(ALL_ITEMS), "두 점수가 28개를 겹치지 않게 나눈다"
assert set(SOLO_ITEMS) <= set(SECURITY_ITEMS), "혼자 해당 항목은 모두 보안 쪽"
assert sum(SEVERITY_POINTS[SEVERITY[i]] for i in ALL_ITEMS) == 200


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


def security_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), SECURITY_ITEMS)


def quality_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), QUALITY_ITEMS)


def solo_summary(results: Iterable[CheckResult]) -> dict:
    """혼자만 써도 해당하는 항목(10개)의 점검 수와 실패 항목. 점수가 아니라 표시용."""
    by_id = {r.item_id: r.status for r in results}
    st = {i: by_id.get(i, Status.NOT_CHECKED) for i in SOLO_ITEMS}
    return {
        "total": len(SOLO_ITEMS),
        "checked": sum(s in (Status.PASS, Status.FAIL, Status.UNKNOWN) for s in st.values()),
        "failed": [i for i, s in st.items() if s is Status.FAIL],
    }

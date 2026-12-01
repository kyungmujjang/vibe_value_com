"""(2026-12-01부터 결과 화면에 안 씀 — 유료도 등급 묶음 `scanner/report.py`. `SEVERITY`·`ALL_ITEMS`는 공용, `compute`는 eval.repro·compare_llm만)
점수 계산: CLAUDE.md "점검 항목" 표의 심각도·분야를 그대로 옮긴 것.

**2026-11-27 재결정 (사용자: "혼자쓰기는 판단 안 할래"): 점수 두 개 — 보안(`SECURITY_ITEMS`)·완성도(`QUALITY_ITEMS`). 혼자 쓰기 안전도는 없앰.**
  - 보안 = 키·.env·AI 비용·DB 규칙·관리자·권한·인젝션·챗봇·패키지·HTTPS·헤더·민감 파일·에러·개인정보·개발 설정·요청 폭주·사업자 정보(31, 2026-11-27) (20개)
  - 완성도 = 확인 없는 삭제·버전 고정·README·다른 PC 실행·라이선스·모바일·미리보기·미완성 흔적·버튼·에러 삼키기 (10개)
(옛) 점수 세 개 (2026-11-26 재결정 — 서비스의 주 대상은 **혼자 작업용으로 만든 바이브 코딩 프로그램**):
  - **혼자 쓰기 안전도** (`SOLO_ITEMS`, 10개, 주 점수): 키 노출·git 기록·AI 비용·권한·확인 없는 삭제·패키지·요청 폭주 — 혼자 써도 내 돈·내 파일이 위험한 것.
  - **공유 보안** (`SHARE_SECURITY_ITEMS`, 11개, 부가): 남이 쓰거나 볼 때 생기는 위험 — DB 열림·관리자·인젝션·챗봇·HTTPS·헤더·민감 파일·에러·개인정보·개발 설정.
  - **완성도** (`QUALITY_ITEMS`, 7개, 부가): README·다른 PC 실행·라이선스·모바일·공유 미리보기·미완성 흔적·버튼.
  - 경과: 처음엔 혼자 쓰기 안전도 + 공유 적합도(28개 전부) → 공유 점수에 보안·디자인이 섞여 의미 불명(맞후임 실점검)
    → 같은 날 보안(21)+완성도(7)로 바꿨다가 혼자 쓰기 점수가 사라져 서비스 취지와 어긋남 → 지금 구조.
**2026-11-27 재결정: 점수 범위 0~100, 무료 빠른 점검과 같은 식** (아래 `compute`). 아래 -100~+100 설명은 그 전 기록.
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

# 점수 식 (2026-11-27 사용자 결정: 유료도 무료와 같은 0~100, 같은 식). 전에는 유료만 -100~+100 · 배점 25/5/3/2였다.
WEIGHT = {"치명": 4, "높음": 3, "중간": 2, "낮음": 1}  # 심각도 띠의 가운데 값 (항목별 가중치 `ITEM_WEIGHT`는 이 둘레)
CRITICAL_FACTOR = 0.6   # 치명 항목 실패 1개마다 곱한다 (위를 자르는 상한이 아니라 곱셈 → 무엇을 고쳐도 점수가 오른다)
NA_PENALTY = 1          # 해당 없음 1개당 감점 (기능이 적은 프로그램이 쉽게 100을 받지 않게)
NA_PENALTY_MAX = 5
MIN_CHECKED = 3         # 판정한 항목이 이보다 적으면 점수를 내지 않는다 (항목 하나로 낸 점수는 오해만 줌)
UNKNOWN_HOLD = 0.3      # 확인 불가 가중치가 판정 가중치의 이 비율 이상이면 점수 보류 (2026-11-27)
# 확인 불가는 점수를 주지 않는다(수집이 실패할수록 점수가 오르면 안 됨). 그런데 많으면 문제 0개인 앱이 7점·14점처럼 나옴
# (ridm.ai·atelierlaunch.kr 실측). 보류는 점수를 올리지 않으므로 원칙과 맞고, 낮은 숫자로 오해시키지도 않는다.

# 항목 번호 → 심각도 (2026-11-25 확정)
SEVERITY = {
    **{i: "치명" for i in (1, 2, 3, 5, 6, 7)},   # 5번(AI 비용 폭탄) 높음 → 치명 (2026-11-26: 혼자 작업용이 주 대상)
    **{i: "높음" for i in (4, 9, 10, 11, 16, 17, 18)},  # 11번(확인 없는 삭제) 중간 → 높음 (2026-11-27 사용자 결정)
    **{i: "중간" for i in (8, 12, 14, 15, 19, 26, 27)},
    **{i: "낮음" for i in (13, 20, 21, 22, 23, 24, 25, 28)},
    30: "중간",  # 에러를 조용히 삼킴 (2026-11-27 추가, 무료 항목)
    31: "중간",  # 결제는 받는데 사업자 정보 표시 없음 (2026-11-27 추가, 국내 전자상거래법)
}

ALL_ITEMS = tuple(range(1, 29)) + (30, 31)  # 점수를 매기는 항목
INFO_ITEMS = (29,)  # 점수 없이 보여 주기만 (29번 바깥으로 보내는 곳, 2026-11-27)
SECURITY_ITEMS = (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16, 17, 18, 19, 26, 27, 31)  # 보안 (2026-11-27, 31번은 18번처럼 국내 법)
QUALITY_ITEMS = (11, 13, 20, 21, 22, 23, 24, 25, 28, 30)                              # 완성도 (2026-11-27)

# 항목별 가중치 (2026-11-27 사용자: "50점 75점 너무 인위적") — 같은 심각도 항목이 모두 같은 가중치면 판정 항목이 적을 때
# 점수가 0·25·50·75·100처럼 딱 떨어진다. 심각도 띠(치명 3.6~4.6, 높음 2.5~3.5, 중간 1.5~2.5, 낮음 0.6~1.4) 안에서 영향이 큰 순으로 다르게 준다.
# 띠는 겹치지 않으므로 심각도 순서는 그대로다. 치명 실패는 여전히 ×0.6을 곱한다.
ITEM_WEIGHT = {
    1: 4.4, 2: 4.2, 3: 4.6, 5: 4.0, 6: 4.6, 7: 4.2,             # 치명: DB 관리자 키·DB 열림 > AI 키 > 결제 키·관리자 > AI 비용
    4: 3.2, 9: 3.4, 10: 2.6, 11: 3.0, 16: 3.2, 17: 2.6, 18: 2.8,  # 높음: 인젝션 > .env·민감 파일 > 삭제 > 개인정보 동의 > 챗봇·에러
    8: 1.8, 12: 2.2, 14: 2.4, 15: 1.6, 19: 2.0, 26: 1.7, 27: 2.1, 30: 1.9, 31: 2.3,  # 중간: HTTPS > 사업자 정보 > 패키지 > 요청 폭주 > 내 정보 > 에러 삼키기 > 권한 > 개발 설정 > 헤더
    13: 1.2, 20: 0.9, 21: 1.1, 22: 0.7, 23: 1.3, 24: 0.8, 25: 1.0, 28: 1.4,  # 낮음: 버튼 > 모바일 > 버전 > 다른 PC > 미완성 > README > 미리보기 > 라이선스
}
BANDS = {"치명": (3.6, 4.6), "높음": (2.5, 3.5), "중간": (1.5, 2.5), "낮음": (0.6, 1.4)}

assert set(SEVERITY) == set(ALL_ITEMS), "모든 항목에 심각도가 있어야 한다"
assert set(ITEM_WEIGHT) == set(ALL_ITEMS), "모든 항목에 가중치가 있어야 한다"
assert all(BANDS[SEVERITY[i]][0] <= w <= BANDS[SEVERITY[i]][1] for i, w in ITEM_WEIGHT.items()), "가중치는 심각도 띠 안에"
assert sorted(SECURITY_ITEMS + QUALITY_ITEMS) == list(ALL_ITEMS), "두 점수가 모든 항목을 겹치지 않게 나눈다"


@dataclass(frozen=True)
class Score:
    value: int | None  # 0~100. 판정한 항목이 MIN_CHECKED개 미만이면 None
    checked: int         # 통과·실패·확인 불가 (실제로 판정한 항목 수)
    total: int           # 이 점수에 속한 전체 항목 수
    not_applicable: int
    not_checked: int
    critical_failures: tuple[int, ...] = ()  # 실패한 치명 항목 번호 (화면의 "치명 문제 있음" 표시용)
    passed: int = 0
    held: bool = False   # 확인 불가가 많아 점수를 보류함 (value는 None)

    def label(self, name: str) -> str:
        shown = "점수 보류 (확인 못 한 항목이 많음)" if self.held else "점수 없음" if self.value is None else f"{self.value}점"
        return f"{name} {shown} ({self.total}개 중 {self.checked}개 점검)"


def compute(results: Iterable[CheckResult], items: Iterable[int]) -> Score:
    """0~100 = 100 × (통과 항목 가중치(`ITEM_WEIGHT`) 합 ÷ 판정 항목 가중치 합) × 0.6^(치명 실패 수) − 해당 없음 수(최대 5), 반올림, 최저 0.
    판정 = 통과·실패·확인 불가 (확인 불가는 점수를 주지 않음). 해당 없음·미점검은 분모에서 뺀다.
    무료 빠른 점검(`quick.free_score`)도 이 함수를 쓴다 → 무료·유료 점수가 같은 식 (무료는 항목이 적을 뿐)."""
    items = tuple(items)
    by_id = {r.item_id: r.status for r in results}
    earned = possible = unknown_w = 0
    checked = na = nc = passed = 0
    critical_failed: list[int] = []
    for i in items:
        status = by_id.get(i, Status.NOT_CHECKED)  # 결과가 없는 항목은 미점검
        if status is Status.NOT_APPLICABLE:
            na += 1
            continue
        if status in (Status.NOT_CHECKED, Status.INFO):
            nc += 1
            continue
        checked += 1
        w = ITEM_WEIGHT[i]
        possible += w
        if status is Status.PASS:
            earned += w
            passed += 1
        elif status is Status.UNKNOWN:
            unknown_w += w
        elif status is Status.FAIL and SEVERITY[i] == "치명":
            critical_failed.append(i)
    value = None
    held = checked >= MIN_CHECKED and unknown_w >= UNKNOWN_HOLD * possible
    if checked >= MIN_CHECKED and not held:
        raw = 100 * earned / possible * CRITICAL_FACTOR ** len(critical_failed)
        value = max(0, round(raw) - min(NA_PENALTY_MAX, NA_PENALTY * na))
    return Score(value, checked, len(items), na, nc, tuple(critical_failed), passed, held)


def security_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), SECURITY_ITEMS)


def quality_score(results: Iterable[CheckResult]) -> Score:
    return compute(list(results), QUALITY_ITEMS)

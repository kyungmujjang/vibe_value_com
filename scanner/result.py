"""모든 점검 항목이 공통으로 반환하는 결과 형식."""
from dataclasses import dataclass, field
from enum import Enum


class Status(str, Enum):
    """점검 결과 상태.

    점수 계산 규칙:
    - PASS(통과): 이 항목에서 문제를 찾지 못함 → 배점을 준다. "안전함" 보증은 아니다.
    - FAIL(실패): 문제를 찾음 → 배점을 주지 않는다.
    - UNKNOWN(확인 불가): 필요한 자료(HTML·JS 등)를 다 받지 못해 판정할 수 없음
      → 점수를 주지 않는다. 통과로 취급하면 수집이 실패할수록 점수가 오르는 구멍이 생기기 때문.
      리포트에는 "확인 불가"로 따로 표시하고, 실패(문제 발견)와 섞지 않는다.

    - NOT_APPLICABLE(해당 없음): 그 기능이 아예 없음 (예: 입력 폼이 없는 앱의 18번) → 분모에서 뺀다.
    - INFO(정보): 통과·실패 없이 보여 주기만 함 (29번). `scoring.INFO_ITEMS`라 점수 계산 대상이 아니다.
    - NOT_CHECKED(미점검): 입력 방식 때문에 볼 수 없음 (예: 주소만 넣었을 때의 코드 항목,
      소유 인증 전의 능동 점검, 무료 점검의 AI 판정 항목) → 분모에서 빼고 점수 카드에 점검 범위로 표시한다.

    우선순위: 수집 일부가 실패했더라도 받은 자료에서 문제를 찾았으면 FAIL이다.
    """

    PASS = "통과"
    FAIL = "실패"
    UNKNOWN = "확인 불가"
    NOT_APPLICABLE = "해당 없음"
    NOT_CHECKED = "미점검"
    INFO = "정보"  # 판정이 아니라 보여 주기만 하는 항목 (29번 바깥 전송 목록, 2026-11-27). 어떤 점수에도 안 들어감

    @property
    def in_denominator(self) -> bool:
        """점수 분모에 들어가는 상태: 통과·실패·확인 불가. 해당 없음·미점검은 뺀다."""
        return self in (Status.PASS, Status.FAIL, Status.UNKNOWN)


@dataclass(frozen=True)
class CheckResult:
    item_id: int              # 점검 항목 번호 (CLAUDE.md 표의 #)
    status: Status
    evidence: list[str] = field(default_factory=list)  # 근거. 키는 마스킹된 값만

    @property
    def earns_points(self) -> bool:
        """배점을 받는 상태는 PASS뿐이다. UNKNOWN은 점수를 주지 않는다."""
        return self.status is Status.PASS

    def as_tuple(self) -> tuple[int, Status, list[str]]:
        return (self.item_id, self.status, list(self.evidence))

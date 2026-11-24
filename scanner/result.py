"""모든 점검 항목이 공통으로 반환하는 결과 형식."""
from dataclasses import dataclass, field


@dataclass(frozen=True)
class CheckResult:
    item_id: int              # 점검 항목 번호 (CLAUDE.md 표의 #)
    passed: bool              # True = 이 항목에서 문제를 찾지 못함 (안전 보증 아님)
    evidence: list[str] = field(default_factory=list)  # 근거. 키는 마스킹된 값만

    def as_tuple(self) -> tuple[int, bool, list[str]]:
        return (self.item_id, self.passed, list(self.evidence))

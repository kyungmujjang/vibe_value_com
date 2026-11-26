"""LLM 비용 상한: 점검당 토큰 상한 + 월 예산 상한.

- 비용 = 응답의 usage(입력·출력 토큰, 생각 토큰은 출력에 포함) × 모델 단가. 단가는 2026-11 기준 (달러/백만 토큰).
- 월 사용액은 지금은 JSON 파일에 쌓는다 (`VIBE_LLM_BUDGET_FILE`). 6단계에서 DB로 옮긴다.
- 상한에 걸리면 `BudgetExceeded` → 그 점검의 LLM 항목만 미점검, 규칙 점검은 계속 (CLAUDE.md 결정).
- Anthropic Console 워크스페이스 한도가 바깥 방어선, 이것이 안쪽 방어선이다.
"""
from __future__ import annotations

import json
import os
import threading
import time
from dataclasses import dataclass
from pathlib import Path

PRICES = {  # 모델 → (입력, 출력) 달러/백만 토큰
    "claude-sonnet-5-5": (2.00, 10.00),
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-opus-5-5": (4.00, 20.00),
}
MONTHLY_LIMIT_USD = float(os.environ.get("VIBE_LLM_MONTHLY_USD", "5"))
PER_SCAN_INPUT_TOKENS = 60_000  # 점검 1회 입력 토큰 상한 (항목 3개 합)
_lock = threading.Lock()


class BudgetExceeded(Exception):
    pass


def cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    pin, pout = PRICES.get(model, max(PRICES.values()))  # 모르는 모델은 가장 비싼 값으로 셈
    return (input_tokens * pin + output_tokens * pout) / 1_000_000


@dataclass
class MonthlyBudget:
    path: Path
    limit_usd: float = MONTHLY_LIMIT_USD

    @classmethod
    def default(cls) -> "MonthlyBudget":
        return cls(Path(os.environ.get("VIBE_LLM_BUDGET_FILE", ".llm_budget.json")))

    def _month(self) -> str:
        return time.strftime("%Y-%m", time.gmtime())

    def spent(self) -> float:
        try:
            data = json.loads(self.path.read_text())
        except (OSError, ValueError):
            return 0.0
        return float(data.get(self._month(), 0.0))

    def check(self) -> None:
        if self.spent() >= self.limit_usd:
            raise BudgetExceeded(f"이번 달 LLM 예산 상한(${self.limit_usd:g})에 도달")

    def add(self, usd: float) -> None:
        with _lock:
            try:
                data = json.loads(self.path.read_text())
            except (OSError, ValueError):
                data = {}
            m = self._month()
            data[m] = round(float(data.get(m, 0.0)) + usd, 6)
            self.path.write_text(json.dumps(data))


@dataclass
class ScanBudget:
    """점검 1회 안의 토큰 상한."""
    input_tokens: int = 0
    limit: int = PER_SCAN_INPUT_TOKENS

    def reserve(self, estimated_input: int) -> None:
        if self.input_tokens + estimated_input > self.limit:
            raise BudgetExceeded(f"점검 1회 토큰 상한({self.limit})을 넘음")
        self.input_tokens += estimated_input

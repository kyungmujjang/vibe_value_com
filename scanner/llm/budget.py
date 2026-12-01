"""LLM 비용 상한: 점검당 토큰 상한 + 월 예산 상한.

- 비용 = 응답의 usage(입력·출력 토큰, 생각 토큰은 출력에 포함) × 모델 단가. 단가는 2026-11 기준 (달러/백만 토큰).
- 월 상한·사용액 (2026-12-01): 서버에 `VIBE_SUPABASE_URL`·`VIBE_SUPABASE_SECRET_KEY`가 있으면 **DB**(`llm_budget`·`llm_usage`) —
  운영자가 웹 /reports(운영) 화면에서 상한을 언제든 바꾸고 바로 반영(1분 캐시). DB에 못 닿으면 **막음**(안전 쪽).
  없으면(개발·평가) JSON 파일(`VIBE_LLM_BUDGET_FILE`) + `VIBE_LLM_MONTHLY_USD`. 달은 한국 시간 기준.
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
MONTHLY_LIMIT_USD = float(os.environ.get("VIBE_LLM_MONTHLY_USD", "1"))
PER_SCAN_INPUT_TOKENS = 60_000  # 점검 1회 입력 토큰 상한 (항목 3개 합)
_lock = threading.Lock()


class BudgetExceeded(Exception):
    pass


def month_kst() -> str:
    return time.strftime("%Y-%m", time.gmtime(time.time() + 9 * 3600))


class DbMonthlyBudget:
    """운영자가 바꾸는 월 상한(DB `llm_budget`)과 이번 달 사용액(`llm_usage`). 서버 secret 키로만.
    DB에 못 닿거나 값이 이상하면 BudgetExceeded (예산을 모르는 채로 LLM을 부르지 않음)."""

    CACHE_SEC = 60

    def __init__(self, url: str, key: str, session=None):
        import requests  # 서버에서만
        self.url, self.key = url, key
        self.http = session or requests.Session()
        self._limit: tuple[float, float] | None = None  # (값, 읽은 시각)

    def _h(self) -> dict:
        return {"apikey": self.key, "Authorization": f"Bearer {self.key}", "Content-Type": "application/json"}

    @property
    def limit_usd(self) -> float:
        now = time.time()
        if self._limit and now - self._limit[1] < self.CACHE_SEC:
            return self._limit[0]
        r = self.http.get(f"{self.url}/rest/v1/llm_budget?select=monthly_usd&id=eq.1", headers=self._h(), timeout=5)
        r.raise_for_status()
        v = float(r.json()[0]["monthly_usd"])
        self._limit = (v, now)
        return v

    def spent(self) -> float:
        r = self.http.get(f"{self.url}/rest/v1/llm_usage?select=usd&month=eq.{month_kst()}", headers=self._h(), timeout=5)
        r.raise_for_status()
        rows = r.json()
        return float(rows[0]["usd"]) if rows else 0.0

    def check(self) -> None:
        try:
            limit, spent = self.limit_usd, self.spent()
        except Exception as e:  # noqa: BLE001 — 예산을 모르면 막음
            raise BudgetExceeded(f"LLM 예산을 확인하지 못함 ({type(e).__name__})") from None
        if spent >= limit:
            raise BudgetExceeded(f"이번 달 LLM 예산 상한(${limit:g})에 도달")

    def add(self, usd: float) -> None:
        try:
            self.http.post(f"{self.url}/rest/v1/rpc/add_llm_usage", headers=self._h(),
                           json={"p_month": month_kst(), "p_usd": round(max(usd, 0.0), 6)}, timeout=5).raise_for_status()
        except Exception:  # noqa: BLE001 — 기록 실패는 다음 check에서 다시 읽음 (부른 뒤라 되돌릴 수 없음)
            pass


def cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    pin, pout = PRICES.get(model, max(PRICES.values()))  # 모르는 모델은 가장 비싼 값으로 셈
    return (input_tokens * pin + output_tokens * pout) / 1_000_000


@dataclass
class MonthlyBudget:
    path: Path
    limit_usd: float = MONTHLY_LIMIT_USD

    @classmethod
    def default(cls) -> "MonthlyBudget | DbMonthlyBudget":
        if os.environ.get("VIBE_SUPABASE_URL") and os.environ.get("VIBE_SUPABASE_SECRET_KEY"):
            return DbMonthlyBudget(os.environ["VIBE_SUPABASE_URL"].rstrip("/"), os.environ["VIBE_SUPABASE_SECRET_KEY"])
        return cls(Path(os.environ.get("VIBE_LLM_BUDGET_FILE", ".llm_budget.json")))

    def _month(self) -> str:
        return month_kst()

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

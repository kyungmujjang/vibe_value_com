"""LLM 월 예산 DB판 (2026-12-01): 운영자가 웹에서 바꾸는 상한을 읽고, DB에 못 닿으면 막음."""
import pytest

from scanner.llm import budget as B


class R:
    def __init__(self, j, code=200):
        self._j, self.status_code = j, code

    def json(self):
        return self._j

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(self.status_code)


class S:
    def __init__(self, limit="3", spent=None, fail=False):
        self.limit, self.spent, self.fail, self.posts = limit, spent, fail, []

    def get(self, url, **kw):
        if self.fail:
            raise ConnectionError("down")
        if "llm_budget" in url:
            return R([{"monthly_usd": self.limit}])
        return R([{"usd": self.spent}] if self.spent is not None else [])

    def post(self, url, **kw):
        self.posts.append((url, kw["json"]))
        return R(1)


def test_under_limit_passes_and_adds():
    s = S(limit="3", spent="1.2")
    b = B.DbMonthlyBudget("https://db", "k", s)
    b.check()
    b.add(0.05)
    assert s.posts[0][0].endswith("/rpc/add_llm_usage") and s.posts[0][1]["p_usd"] == 0.05


def test_over_limit_and_zero_limit_block():
    with pytest.raises(B.BudgetExceeded):
        B.DbMonthlyBudget("https://db", "k", S(limit="1", spent="1.0")).check()
    with pytest.raises(B.BudgetExceeded):  # 0달러로 두면 LLM 끔
        B.DbMonthlyBudget("https://db", "k", S(limit="0")).check()


def test_db_down_blocks():
    with pytest.raises(B.BudgetExceeded):
        B.DbMonthlyBudget("https://db", "k", S(fail=True)).check()


def test_default_picks_db_when_env(monkeypatch):
    monkeypatch.setenv("VIBE_SUPABASE_URL", "https://db/")
    monkeypatch.setenv("VIBE_SUPABASE_SECRET_KEY", "k")
    assert isinstance(B.MonthlyBudget.default(), B.DbMonthlyBudget)
    monkeypatch.delenv("VIBE_SUPABASE_URL")
    assert isinstance(B.MonthlyBudget.default(), B.MonthlyBudget)

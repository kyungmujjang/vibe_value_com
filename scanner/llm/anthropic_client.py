"""Anthropic API로 판정을 받는 클라이언트.

- 키는 환경 변수 `VIBE_ANTHROPIC_API_KEY`에서 읽는다 (없으면 `ANTHROPIC_API_KEY`). 코드·로그에 키를 남기지 않는다.
  클라우드 세션에서는 `ANTHROPIC_API_KEY`라는 이름이 셸에 들어오지 않았다 (2026-11-26, 환경에 등록돼 있는데 값이 비어 보임) → 프로젝트 전용 이름을 쓴다.
- 주소는 `https://api.anthropic.com`으로 고정한다 (`VIBE_ANTHROPIC_BASE_URL`로만 바꿀 수 있음).
  클라우드 세션 셸에는 실행 환경용 `ANTHROPIC_BASE_URL`이 있어서, SDK 기본값을 따르면 요청이 우리 워크스페이스가 아닌 곳으로 간다.
- 모델: `VIBE_LLM_MODEL` (기본 Sonnet 5.5). CLAUDE.md: Sonnet 기준선 → Haiku로 정확도가 유지되는지 5단계에서 잰다.
- 생각 깊이는 판정 작업이라 `effort: low`. 응답은 JSON 스키마로 강제.
- 안전 분류기가 보안 코드 분석을 거절할 수 있어 서버 쪽 대체 모델(`fallbacks: "default"`)을 켠다. 그래도 거절되면 refused.
- 재시도는 SDK 기본(2번: 429·5xx·연결 오류).
"""
from __future__ import annotations

import os

from scanner.llm.judge import LlmReply

DEFAULT_MODEL = "claude-sonnet-5-5"
DEFAULT_BASE_URL = "https://api.anthropic.com"


class MissingKey(RuntimeError):
    pass


def api_key() -> str:
    key = os.environ.get("VIBE_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY") or ""
    if not key.strip():
        raise MissingKey("VIBE_ANTHROPIC_API_KEY(또는 ANTHROPIC_API_KEY)가 비어 있음")
    return key.strip()
MAX_TOKENS = 4000
FALLBACK_BETA = "server-side-fallback-2026-07-01"


class AnthropicJudge:
    def __init__(self, model: str | None = None, client=None):
        import anthropic

        self.model = model or os.environ.get("VIBE_LLM_MODEL", DEFAULT_MODEL)
        self.client = client or anthropic.Anthropic(
            api_key=api_key(),
            base_url=os.environ.get("VIBE_ANTHROPIC_BASE_URL", DEFAULT_BASE_URL),  # 셸의 ANTHROPIC_BASE_URL은 무시
            timeout=60.0,
        )

    def complete(self, system: str, user: str, schema: dict) -> LlmReply:
        kwargs = {}
        if self.model.startswith(("claude-sonnet-5-5", "claude-opus-5-5")):
            kwargs = {"betas": [FALLBACK_BETA], "fallbacks": "default"}
        resp = self.client.beta.messages.create(
            model=self.model,
            max_tokens=MAX_TOKENS,
            system=system,
            messages=[{"role": "user", "content": user}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
            **kwargs,
        )
        usage = resp.usage
        if resp.stop_reason == "refusal":
            return LlmReply("", usage.input_tokens, usage.output_tokens, self.model, refused=True)
        text = next((b.text for b in resp.content if getattr(b, "type", "") == "text"), "")
        return LlmReply(text, usage.input_tokens, usage.output_tokens, self.model)

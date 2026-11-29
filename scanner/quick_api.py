"""무료 빠른 점검만 하는 작은 점검 서버 (Vercel Python 함수로 배포, 진입점 `api/index.py`).

전체판(`scanner.api`)은 브라우저(Playwright)를 띄우는 정밀 점검까지 있어 Vercel에서 못 돌림.
무료 점검은 글자 규칙 + 정적 받기(requests)뿐이라 이 파일은 브라우저·AI 라이브러리를 불러오지 않는다.

- `POST /quick/url` {"url"} · `GET /health`
- **코드는 받지 않음 (2026-11-29)**: 붙여 넣은 코드·zip은 사용자 브라우저(`web/lib/check/`)에서 점검하므로 `/quick/code`를 없앰 (쓰지 않는 창구 = 공격받을 곳).
- 배포본(`VERCEL` 환경 변수 있음)에서 열쇠(`VIBE_SCANNER_TOKEN`)가 없으면 전부 막음 (열린 채로 배포되는 사고 방지).
"""
from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from scanner import quick
from scanner.api_common import harden
from scanner.netguard import BlockedTarget, check_url

MAX_BODY_BYTES = 4_500_000  # Vercel 함수 본문 상한

app = FastAPI(title="VIBEL 무료 점검", docs_url=None, redoc_url=None, openapi_url=None)
harden(app, MAX_BODY_BYTES)


@app.middleware("http")
async def _need_token_when_deployed(request, call_next):
    if os.environ.get("VERCEL") and not os.environ.get("VIBE_SCANNER_TOKEN") and request.url.path != "/health":
        return JSONResponse({"detail": "점검 서버 설정 없음"}, status_code=503)
    return await call_next(request)


class UrlRequest(BaseModel):
    url: str = Field(min_length=4, max_length=2048)


@app.get("/health")
def health() -> dict:
    return {"ok": True}


@app.post("/quick/url")
def post_quick_url(body: UrlRequest) -> dict:
    url = body.url.strip()
    if "://" not in url:
        url = "https://" + url
    try:
        check_url(url)
    except BlockedTarget as e:
        raise HTTPException(400, str(e))
    return quick.quick_url(url)


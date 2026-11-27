"""무료 빠른 점검만 하는 작은 점검 서버 (Vercel Python 함수로 배포, 진입점 `api/index.py`).

전체판(`scanner.api`)은 브라우저(Playwright)를 띄우는 정밀 점검까지 있어 Vercel에서 못 돌림.
무료 점검은 글자 규칙 + 정적 받기(requests)뿐이라 이 파일은 브라우저·AI 라이브러리를 불러오지 않는다.

- `POST /quick/url` {"url"} · `POST /quick/code` {"files"} · `GET /health`
- zip 업로드는 없음: Vercel 함수 요청 본문 상한 4.5MB (zip 20MB). 웹도 아직 붙여넣기·주소만 씀.
- 배포본(`VERCEL` 환경 변수 있음)에서 열쇠(`VIBE_SCANNER_TOKEN`)가 없으면 전부 막음 (열린 채로 배포되는 사고 방지).
"""
from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from scanner import quick
from scanner.api_common import harden
from scanner.code_input import MAX_FILE_BYTES, MAX_FILES, CodeInputError, from_pasted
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


class CodeFileIn(BaseModel):
    path: str = Field(min_length=1, max_length=300)
    text: str = Field(max_length=MAX_FILE_BYTES)


class CodeRequest(BaseModel):
    files: list[CodeFileIn] = Field(min_length=1, max_length=MAX_FILES)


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


@app.post("/quick/code")
def post_quick_code(body: CodeRequest) -> dict:
    try:
        code = from_pasted([(f.path, f.text) for f in body.files])
    except CodeInputError as e:
        raise HTTPException(400, str(e))
    result = quick.quick_code(code)
    del code, body  # 원문을 오래 들고 있지 않는다
    return result

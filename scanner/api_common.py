"""점검 서버 공통 보호 장치 (`scanner.api` 전체판과 `scanner.quick_api` 무료판이 같이 씀).

- 본문 크기 상한(413), 보안 헤더(15번), 오류 응답에 스택·입력값 없음(17번, 붙여 넣은 키 보호).
- 열쇠(`VIBE_SCANNER_TOKEN`)가 설정돼 있으면 `X-Scanner-Token` 머리글이 같을 때만 받음 (/health 제외).
  인터넷에 공개된 점검 서버는 누구나 불러 남의 사이트를 긁는 통로가 될 수 있음 → VIBEL 웹 서버만 부르게.
"""
from __future__ import annotations

import hmac
import os

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

TOKEN_HEADER = "x-scanner-token"
OPEN_PATHS = {"/health"}


def token_ok(sent: str | None, want: str | None) -> bool:
    if not want:  # 열쇠를 안 정한 곳(로컬 개발)은 열어 둠. 배포본은 quick_api가 열쇠 없으면 막음
        return True
    return bool(sent) and hmac.compare_digest(sent.encode(), want.encode())


def harden(app: FastAPI, max_body: int) -> None:
    @app.middleware("http")
    async def _guard(request: Request, call_next):
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > max_body:
            response = JSONResponse({"detail": "요청이 너무 큼"}, status_code=413)
        elif request.url.path not in OPEN_PATHS and not token_ok(
                request.headers.get(TOKEN_HEADER), os.environ.get("VIBE_SCANNER_TOKEN")):
            response = JSONResponse({"detail": "허용되지 않은 요청"}, status_code=401)
        else:
            response = await call_next(request)
        if response.headers.get("content-type") == "application/json":  # 한글이 깨지지 않게 (아이패드 브라우저에서 확인)
            response.headers["content-type"] = "application/json; charset=utf-8"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Content-Security-Policy"] = "frame-ancestors 'none'"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(RequestValidationError)
    async def _validation(_request: Request, exc: RequestValidationError):
        # 입력값(붙여 넣은 코드에 진짜 키가 있을 수 있음)을 응답에 담지 않는다
        fields = sorted({".".join(str(p) for p in e.get("loc", ())[1:]) or "body" for e in exc.errors()})
        return JSONResponse({"detail": "입력 형식이 맞지 않음", "fields": fields}, status_code=422)

    @app.exception_handler(Exception)
    async def _unexpected(_request: Request, exc: Exception):
        return JSONResponse({"detail": "점검 서버 오류"}, status_code=500)

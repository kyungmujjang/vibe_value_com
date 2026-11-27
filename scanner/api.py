"""점검 서버 (FastAPI). 실행: `uvicorn scanner.api:app` (개발: `--reload`).

엔드포인트
무료 빠른 점검 (놓치기 쉬운 18가지, 몇 초, AI 없음 — `scanner.quick`)
- `POST /quick/url` {"url"} · `POST /quick/upload` (zip 또는 파일 한 장) · `POST /quick/code` {"files"} → 200 점수 0~100 + 문제 분야·개수
정밀 점검 (유료 예정, 지금은 결제·AI 판정 연결 전 — 결과에 설명·수정 프롬프트 `guide`)
- `POST /scan/url` {"url": "..."} → 202 {"job_id"} : 배포 주소 점검(약 45초)을 접수한다.
- `GET /scan/{job_id}` → 진행 상태 + 지금까지 나온 결과(빠른 항목부터 채워짐) + 다 끝나면 점수 카드 결과.
- `POST /scan/code` {"files": [{"path", "text"}]} → 200 점수 카드 결과 : 코드 붙여넣기(④) 점검. 몇 초라 바로 돌려준다.
- `GET /health`

지키는 것 (CLAUDE.md 절대 규칙)
- 소유 인증 증표를 만들지 않는다 → 능동 점검(6·16번, 17번 세부)은 미점검. 소유 인증은 6단계.
- 내부망 주소는 거절한다 (`scanner.netguard`, SSRF 방지).
- 붙여 넣은 코드는 메모리에서만 쓰고 저장·기록하지 않는다. 입력 검사 오류 응답에 입력값을 되돌려 보내지 않는다
  (FastAPI 기본 422 응답은 입력을 그대로 담으므로 바꿨다).
- 오류 응답에 스택·경로를 넣지 않는다 (17번을 이 서비스도 통과해야 함). 보안 헤더를 붙인다 (15번).
- 작업 번호는 추측할 수 없는 무작위 값. 결과는 메모리에 1시간만 둔다 (결과 저장 DB는 6단계).
- 브라우저 동시 실행은 `MAX_WORKERS`개, 대기는 `MAX_PENDING`개까지 (넘으면 503).

아직 없는 것 (6단계): 하루 제한(IP), 유료 정밀 점검의 결제·AI 판정 연결, 결과 저장, 소유 인증.
"""
from __future__ import annotations

import secrets
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Optional

from fastapi import File, UploadFile, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from scanner import code_checks, guide, report
from scanner.code_input import (CodeInputError, MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES, MAX_ZIP_BYTES, from_pasted,
                                from_upload)
from scanner import quick
from scanner.netguard import BlockedTarget, check_url
from scanner.result import CheckResult
from scanner.url_scan import scan_url

MAX_WORKERS = 2
MAX_PENDING = 10
JOB_TTL_S = 3600
MAX_BODY_BYTES = max(MAX_TOTAL_BYTES, MAX_ZIP_BYTES) + 1_000_000  # zip 업로드(20MB)까지

app = FastAPI(title="vibe_value 점검 서버", docs_url="/docs", redoc_url=None)
_executor = ThreadPoolExecutor(max_workers=MAX_WORKERS)
_lock = threading.Lock()


@dataclass
class Job:
    url: str
    created: float = field(default_factory=time.time)
    status: str = "queued"  # queued → running → done | error
    results: list[CheckResult] = field(default_factory=list)
    report: Optional[dict] = None
    error: Optional[str] = None


_jobs: dict[str, Job] = {}


class UrlRequest(BaseModel):
    url: str = Field(min_length=4, max_length=2048)


class CodeFileIn(BaseModel):
    path: str = Field(min_length=1, max_length=300)
    text: str = Field(max_length=MAX_FILE_BYTES)


class CodeRequest(BaseModel):
    files: list[CodeFileIn] = Field(min_length=1, max_length=MAX_FILES)


@app.middleware("http")
async def _guard(request: Request, call_next):
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_BODY_BYTES:
        return JSONResponse({"detail": "요청이 너무 큽니다"}, status_code=413)
    response = await call_next(request)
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
    return JSONResponse({"detail": "입력 형식이 맞지 않습니다", "fields": fields}, status_code=422)


@app.exception_handler(Exception)
async def _unexpected(_request: Request, exc: Exception):
    return JSONResponse({"detail": "점검 서버 오류"}, status_code=500)


def _cleanup() -> None:
    now = time.time()
    with _lock:
        for jid in [j for j, job in _jobs.items() if now - job.created > JOB_TTL_S]:
            del _jobs[jid]


def _run(job_id: str) -> None:
    job = _jobs[job_id]
    job.status = "running"
    try:
        scan_url(job.url, proof=None, on_result=job.results.append)
        job.report = report.build(job.results, "url", guide=True, platform=guide.detect_platform(url=job.url))
        job.status = "done"
    except Exception as e:
        job.status, job.error = "error", type(e).__name__


@app.get("/health")
def health() -> dict:
    return {"ok": True}


@app.post("/scan/url", status_code=202)
def post_scan_url(body: UrlRequest) -> dict:
    url = body.url.strip()
    if "://" not in url:
        url = "https://" + url
    try:
        check_url(url)
    except BlockedTarget as e:
        raise HTTPException(400, str(e))
    _cleanup()
    with _lock:
        pending = sum(1 for j in _jobs.values() if j.status in ("queued", "running"))
        if pending >= MAX_WORKERS + MAX_PENDING:
            raise HTTPException(503, "점검 요청이 많습니다. 잠시 뒤 다시 시도해 주세요")
        job_id = secrets.token_urlsafe(16)
        _jobs[job_id] = Job(url)
    _executor.submit(_run, job_id)
    return {"job_id": job_id, "status": "queued"}


@app.get("/scan/{job_id}")
def get_scan(job_id: str) -> dict:
    job = _jobs.get(job_id)
    if job is None:
        raise HTTPException(404, "점검 기록이 없습니다 (1시간이 지났거나 잘못된 번호)")
    out = {"job_id": job_id, "url": job.url, "status": job.status,
           "done_items": [r.item_id for r in job.results]}
    if job.status == "done":
        out["report"] = job.report
    elif job.status == "error":
        out["error"] = "점검 중 오류가 났습니다"
    else:
        out["partial"] = report.build(list(job.results), "url")
    return out


@app.post("/quick/url")
def post_quick_url(body: UrlRequest) -> dict:
    """무료 빠른 점검 (몇 초, LLM 0). 바로 결과를 돌려준다."""
    url = body.url.strip()
    if "://" not in url:
        url = "https://" + url
    try:
        check_url(url)
    except BlockedTarget as e:
        raise HTTPException(400, str(e))
    return quick.quick_url(url)


@app.post("/quick/upload")
async def post_quick_upload(file: UploadFile = File(...)) -> dict:
    """무료 빠른 점검 — 파일 입력 (2026-11-26 결정): zip(프로젝트 전체) 또는 글자 파일 한 장."""
    data = await file.read(MAX_ZIP_BYTES + 1)
    try:
        code = from_upload(file.filename or "upload", data)
    except CodeInputError as e:
        raise HTTPException(400, str(e))
    result = quick.quick_code(code)
    del code, data
    return result


@app.post("/quick/code")
def post_quick_code(body: CodeRequest) -> dict:
    try:
        code = from_pasted([(f.path, f.text) for f in body.files])
    except CodeInputError as e:
        raise HTTPException(400, str(e))
    result = quick.quick_code(code)
    del code, body
    return result


@app.post("/scan/code")
def post_scan_code(body: CodeRequest) -> dict:
    try:
        code = from_pasted([(f.path, f.text) for f in body.files])
    except CodeInputError as e:
        raise HTTPException(400, str(e))
    result = report.build(code_checks.run(code), "code", guide=True,
                          platform=guide.detect_platform(paths=[f.path for f in code.files]))
    del code, body  # 원문을 오래 들고 있지 않는다
    return result

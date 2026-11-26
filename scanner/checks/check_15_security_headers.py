"""점검 항목 15: 보안 헤더 누락.

실패 조건 (CLAUDE.md): 둘 중 하나라도 없으면 실패.
① 화면 끼워 넣기(클릭재킹) 방지: 응답 헤더 `X-Frame-Options: DENY/SAMEORIGIN` 또는 CSP 헤더의 `frame-ancestors`
② `X-Content-Type-Options: nosniff`
- **응답 헤더만 인정한다.** `<meta>` CSP의 frame-ancestors는 브라우저가 무시한다 (8호 오탐 함정).
- `Content-Security-Policy-Report-Only`는 막지 않으므로 인정하지 않는다. `frame-ancestors *`도 막지 않으므로 불인정.
- CSP 전체는 감점하지 않고, 없으면 근거에 "권장"으로만 남긴다.
"""
from __future__ import annotations

import re
from typing import Optional

from scanner.http import Request, Response, default_request, get_same_site
from scanner.result import CheckResult, Status

ITEM_ID = 15
RECOMMEND_CSP = "권장(감점 없음): Content-Security-Policy 헤더 없음"
_FRAME_ANCESTORS = re.compile(r"(?:^|;)\s*frame-ancestors\s+([^;]*)", re.IGNORECASE)


def frame_protection(resp: Response) -> Optional[str]:
    xfo = resp.header("x-frame-options").strip().upper()
    if xfo in ("DENY", "SAMEORIGIN"):
        return f"X-Frame-Options: {xfo}"
    m = _FRAME_ANCESTORS.search(resp.header("content-security-policy"))
    if m and m.group(1).strip() not in ("", "*"):
        return f"CSP frame-ancestors {m.group(1).strip()}"
    return None


def judge(resp: Response) -> CheckResult:
    missing, evidence = [], []
    frame = frame_protection(resp)
    if frame is None:
        missing.append("화면 끼워 넣기 방지 없음 (X-Frame-Options DENY/SAMEORIGIN 또는 CSP frame-ancestors 응답 헤더)")
    if resp.header("x-content-type-options").strip().lower() != "nosniff":
        missing.append("X-Content-Type-Options: nosniff 없음")
    if not resp.header("content-security-policy"):
        evidence.append(RECOMMEND_CSP)
    return CheckResult(ITEM_ID, Status.FAIL if missing else Status.PASS, missing + evidence)


def check(url: str, request: Optional[Request] = None, **_: object) -> CheckResult:
    try:
        resp = get_same_site(url, request or default_request)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면 응답을 받지 못함 ({type(e).__name__})"])
    if resp.status >= 400 or 300 <= resp.status < 400:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면 응답이 HTTP {resp.status}라 헤더를 판정하지 않음"])
    return judge(resp)

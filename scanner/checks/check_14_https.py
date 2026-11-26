"""점검 항목 14: HTTPS 미적용.

실패 조건 (CLAUDE.md): http → https 이동도 없고 HSTS 헤더도 없음. HSTS가 있으면 통과.
- https 응답에 `Strict-Transport-Security`(max-age > 0)가 있으면 통과.
- 없으면 http 주소에 요청해서 같은 사이트의 https로 이동(3xx)시키면 통과.
- http는 열려 있는데 https로 보내지 않으면 실패. https가 아예 안 열리고 http만 되면 실패.
- http 자체가 열리지 않으면(접속 거부) 암호화 안 된 접속 통로가 없으므로 통과.
- 둘 다 못 받으면 확인 불가.
"""
from __future__ import annotations

import re
from typing import Optional
from urllib.parse import urljoin, urlsplit, urlunsplit

from scanner.http import Request, Response, default_request, get_same_site
from scanner.result import CheckResult, Status

ITEM_ID = 14
_MAX_AGE = re.compile(r"max-age\s*=\s*\"?(\d+)", re.IGNORECASE)


def _with_scheme(url: str, scheme: str) -> str:
    p = urlsplit(url)
    return urlunsplit((scheme, p.netloc, p.path or "/", p.query, ""))


def hsts_ok(resp: Response) -> bool:
    m = _MAX_AGE.search(resp.header("strict-transport-security"))
    return bool(m) and int(m.group(1)) > 0


def check(url: str, request: Optional[Request] = None, **_: object) -> CheckResult:
    request = request or default_request
    https_url, http_url = _with_scheme(url, "https"), _with_scheme(url, "http")
    host = urlsplit(url).hostname

    https_resp: Optional[Response] = None
    https_err = ""
    try:
        https_resp = get_same_site(https_url, request)
        if hsts_ok(https_resp):
            return CheckResult(ITEM_ID, Status.PASS, [f"HSTS 헤더 있음: {https_resp.header('strict-transport-security')}"])
    except Exception as e:
        https_err = type(e).__name__

    try:
        http_resp = request(http_url)
    except Exception as e:
        if https_resp is not None:
            return CheckResult(ITEM_ID, Status.PASS, [f"http 접속이 열리지 않음 ({type(e).__name__}), https만 응답"])
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"https·http 모두 응답 없음 ({https_err}, {type(e).__name__})"])

    if http_resp.status in (301, 302, 307, 308):
        target = urljoin(http_url, http_resp.header("location"))
        t = urlsplit(target)
        if t.scheme == "https" and t.hostname == host:
            return CheckResult(ITEM_ID, Status.PASS, [f"http → https 이동 ({http_resp.status}), HSTS 헤더는 없음"])
    if https_resp is None:
        return CheckResult(ITEM_ID, Status.FAIL, [f"https 접속 안 됨 ({https_err}), http로만 열림 (HTTP {http_resp.status})"])
    return CheckResult(ITEM_ID, Status.FAIL, [f"http 주소가 https로 이동하지 않음 (HTTP {http_resp.status}), HSTS 헤더도 없음"])

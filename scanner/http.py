"""응답 상태·헤더까지 필요한 점검(14~17번 등)이 쓰는 요청 함수.

- 요청 함수는 주소 하나를 GET하고 이동(3xx)은 따라가지 않는다. 따라갈지는 점검 항목이 정한다
  (같은 사이트 안에서만 따라가서 남의 사이트에 요청하지 않게).
- 테스트는 `Request` 자리에 가짜 함수를 넣어 네트워크 없이 돈다.
"""
from __future__ import annotations

import re

from dataclasses import dataclass, field
from typing import Callable
from urllib.parse import urljoin, urlsplit

from scanner.collect import _BLOCKED_BODY, USER_AGENT, BlockedError

MAX_BODY = 200_000  # 판정에 필요한 만큼만 읽는다
MAX_REDIRECTS = 5


@dataclass
class Response:
    url: str
    status: int
    headers: dict[str, str] = field(default_factory=dict)  # 이름은 소문자
    text: str = ""

    def header(self, name: str) -> str:
        return self.headers.get(name.lower(), "")


Request = Callable[[str], Response]



_CHARSET = re.compile(rb"""<meta[^>]+charset\s*=\s*["']?([A-Za-z0-9_-]+)""", re.IGNORECASE)


def body_encoding(content_type: str, raw: bytes) -> str:
    """응답 글자의 인코딩: 헤더 charset → HTML의 <meta charset> → UTF-8.
    requests는 헤더에 charset이 없는 text/*를 ISO-8859-1로 읽어 한글이 깨진다 (2026-11-27 ridm.ai 제목 "ë¦¬ë…")."""
    m = re.search(r"charset\s*=\s*[\"']?([A-Za-z0-9_-]+)", content_type or "", re.IGNORECASE)
    if m:
        return m.group(1)
    m = _CHARSET.search(raw[:4096])
    return m.group(1).decode("ascii") if m else "utf-8"


def default_request(url: str, timeout: float = 10) -> Response:
    import requests

    from scanner.netguard import check_url

    check_url(url)

    resp = requests.get(
        url, timeout=timeout, allow_redirects=False, headers={"User-Agent": USER_AGENT}, stream=True
    )
    try:
        raw = resp.raw.read(MAX_BODY, decode_content=True) or b""
    finally:
        resp.close()
    try:
        text = raw.decode(body_encoding(resp.headers.get("content-type", ""), raw), errors="replace")
    except LookupError:  # 모르는 인코딩 이름
        text = raw.decode("utf-8", errors="replace")
    if resp.status_code in (403, 429, 503) and _BLOCKED_BODY.search(text[:2000]):
        raise BlockedError(f"사이트가 자동 요청을 막음 (HTTP {resp.status_code})")
    return Response(url, resp.status_code, {k.lower(): v for k, v in resp.headers.items()}, text)


def get_same_site(url: str, request: Request) -> Response:
    """같은 사이트(같은 host) 안의 이동만 따라간다. 다른 사이트로 가는 이동은 그 응답에서 멈춘다."""
    host = urlsplit(url).hostname
    resp = request(url)
    for _ in range(MAX_REDIRECTS):
        if resp.status not in (301, 302, 303, 307, 308):
            break
        nxt = urljoin(resp.url, resp.header("location"))
        if urlsplit(nxt).hostname != host:
            break
        resp = request(nxt)
    return resp

"""내부망 요청 막기 (SSRF 방지). 점검 서버는 사용자가 준 주소에 요청하므로,
그 주소나 페이지 안의 자원이 서버 내부(localhost, 10.x, 169.254.169.254 클라우드 메타데이터 등)를 가리키면 막는다.

- 주소 이름을 DNS로 풀어 **모든** 주소가 공인 주소일 때만 허용한다.
- 쓰는 곳: 정적 요청(`collect.default_fetch`, `http.default_request`, 6번 DB 요청), 브라우저(모든 요청을 가로채 검사).
- 테스트는 이 컴퓨터 안 시험 서버(127.0.0.1)를 쓰므로 `ALLOW_PRIVATE`를 켠다 (`tests/conftest.py`). 서비스에서는 끈다.
- 한계: DNS 재바인딩(검사 뒤 주소가 바뀜)은 막지 못한다. 6단계 배포 때 서버 방화벽으로 내부망 출구를 막는 것과 같이 쓴다.
"""
from __future__ import annotations

import ipaddress
import os
import socket
from functools import lru_cache
from urllib.parse import urlsplit

ALLOW_PRIVATE = os.environ.get("VIBE_ALLOW_PRIVATE_NETWORK") == "1"
_BLOCKED_NAMES = {"localhost", "localhost.localdomain", "metadata.google.internal", "metadata"}


class BlockedTarget(Exception):
    """내부망·잘못된 주소라 요청하지 않음."""


@lru_cache(maxsize=1024)
def _resolves_public(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return True  # 못 풀면 요청 자체가 실패한다 (막을 필요 없음)
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global or ip.is_multicast:
            return False
    return True


def is_allowed_host(host: str | None) -> bool:
    if ALLOW_PRIVATE:
        return True
    if not host:
        return False
    host = host.strip("[]").lower().rstrip(".")
    if host in _BLOCKED_NAMES or host.endswith((".localhost", ".internal", ".local")):
        return False
    try:
        ip = ipaddress.ip_address(host)
        return ip.is_global and not ip.is_multicast
    except ValueError:
        return _resolves_public(host)


def check_url(url: str) -> str:
    """http(s) 공인 주소만 통과. 아니면 BlockedTarget."""
    p = urlsplit(url)
    if p.scheme not in ("http", "https"):
        raise BlockedTarget(f"http/https 주소만 점검합니다: {p.scheme or '형식 없음'}")
    if p.username or p.password:
        raise BlockedTarget("주소에 아이디·비밀번호를 넣을 수 없습니다")
    if not is_allowed_host(p.hostname):
        raise BlockedTarget(f"내부망·사설 주소는 점검하지 않습니다: {p.hostname}")
    return url


def browser_allows(url: str) -> bool:
    """브라우저 요청 가로채기용. http(s)가 아닌 것(data:, blob:)은 네트워크 요청이 아니라 통과."""
    if not url.startswith(("http:", "https:")):
        return True
    return is_allowed_host(urlsplit(url).hostname)

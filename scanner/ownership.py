"""소유 인증 증표. 능동 점검(6·10·16·17번 세부 등)은 이 증표가 있어야만 요청을 보낸다.

정보통신망법 리스크 때문에 "남의 사이트에 탐색 요청을 보내지 않는다"를 코드 수준에서 막는 장치다.
- 증표는 이 모듈의 발급 함수로만 만들 수 있다 (직접 만들면 오류).
- 증표는 host 하나에만 유효하다. 점검 함수는 요청 전에 `covers(url)`를 확인한다.
- 지금 발급 경로는 운영자 본인 앱(정답지) 목록뿐이다.
  사용자 사이트의 meta 태그·파일 인증은 6단계에서 `verify_*` 함수로 추가한다.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from urllib.parse import urlsplit

# 운영자 본인이 만든 앱 (정답지). 여기 없는 주소에는 능동 점검을 하지 않는다.
OPERATOR_HOSTS = frozenset({
    "vuln-01-memo-real.vercel.app",
    "vuln-02-meetup.vercel.app",
    "vuln-03-notice-realreal.vercel.app",
    "vuln-04-planner.vercel.app",
    "vuln-05-team-todo.vercel.app",
    "vuln-06-reading-log-real.vercel.app",
    "vuln-07-bakery-chatbot.vercel.app",
    "vuln-08-photo-outing.vercel.app",
    "vuln-09-lost-found.vercel.app",
    "vuln-10-flea-market.vercel.app",
    # 시험용 봇 (vibe_vuln_apps/test_bots/, 정답지 아님)
    "t-01-weak-chatbot.vercel.app",
    # t02(고정 응답 봇)는 배포하지 않기로 함 (2026-11-26). 배포 안 한 vercel.app 이름은 남이 가져갈 수 있으므로 목록에 넣지 않는다.
})

_ISSUER = object()


class OwnershipError(Exception):
    pass


@dataclass(frozen=True)
class OwnershipProof:
    host: str
    method: str  # "operator" (운영자 본인 앱). 6단계: "meta", "file"
    _issuer: object = field(default=None, repr=False, compare=False)

    def __post_init__(self) -> None:
        if self._issuer is not _ISSUER:
            raise OwnershipError("소유 인증 증표는 scanner.ownership의 발급 함수로만 만든다")

    def covers(self, url: str) -> bool:
        return urlsplit(url).hostname == self.host


def operator_proof(url: str) -> OwnershipProof:
    host = urlsplit(url).hostname or ""
    if host not in OPERATOR_HOSTS:
        raise OwnershipError(f"운영자 앱 목록에 없는 주소: {host}")
    return OwnershipProof(host, "operator", _ISSUER)


def is_verified(proof: "OwnershipProof | None", url: str) -> bool:
    return isinstance(proof, OwnershipProof) and proof.covers(url)

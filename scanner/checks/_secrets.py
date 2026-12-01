"""키 노출 점검(1·2·3번)이 함께 쓰는 도구: 마스킹, 중복 묶기, 배포 주소 점검 흐름.

- 키 전체 값은 결과에 남기지 않는다. `mask`가 앞부분만 남기고, 중복 판정은 지문(해시)으로 한다.
- `run_on_url`은 1번에서 정한 상태 규칙을 그대로 쓴다:
  키 발견 → 실패 / 키 없음 + 모든 자료 수집 성공 → 통과 / 키 없음 + 하나라도 못 받음 → 확인 불가.
"""
from __future__ import annotations

import hashlib
from typing import Callable, Iterable, Optional

from scanner.collect import Fetch, PageSources, collect, default_fetch
from scanner.result import CheckResult, Status

MASK_LEN = 10

Sources = Iterable[tuple[str, str]]


def mask(secret: str) -> str:
    """앞 10자 + "...". 짧은 비밀값(네이버 Client Secret은 10자)은 앞 1/3만 남겨 전체가 드러나지 않게 한다."""
    return secret[: min(MASK_LEN, len(secret) // 3)] + "..."


def fingerprint(secret: str) -> str:
    """중복 판정용 지문. 마스킹 값은 앞부분이 겹치기 쉬워(sk-proj-, eyJhbGciOi) 쓰지 않는다.
    지문은 점검 중에만 쓰고 결과에는 넣지 않는다."""
    return hashlib.sha256(secret.encode()).hexdigest()


class Findings:
    """같은 비밀값은 파일이 달라도 1건으로 묶고, 발견 위치를 모두 모은다."""

    def __init__(self) -> None:
        self._found: dict[str, tuple[str, str, list[str]]] = {}  # 지문 → (종류, 표시 값, 위치들)

    def add(self, kind: str, secret: str, origin: str, shown: Optional[str] = None) -> None:
        fp = fingerprint(secret)
        if fp not in self._found:
            self._found[fp] = (kind, shown if shown is not None else mask(secret), [])  # 전체 값은 여기서 버린다
        origins = self._found[fp][2]
        if origin not in origins:
            origins.append(origin)

    def items(self):
        return self._found.items()

    def fingerprints(self) -> set[str]:
        return set(self._found)

    def result(self, item_id: int) -> CheckResult:
        evidence = [
            f"{kind} 노출: {shown} (위치: {', '.join(origins)})"
            for kind, shown, origins in self._found.values()
        ]
        return CheckResult(item_id, Status.FAIL if evidence else Status.PASS, evidence)


def run_on_url(
    item_id: int,
    scan_texts: Callable[[Sources], CheckResult],
    url: str,
    fetch: Optional[Fetch] = None,
    browser: Optional[Callable[[str], PageSources]] = None,
    page: Optional[PageSources] = None,
) -> CheckResult:
    """배포 주소에서 내려오는 HTML·JS를 모아(`scanner.collect.collect`) `scan_texts`로 검사한다.

    - page를 넘기면 다시 모으지 않는다 (1·2·3번이 브라우저 수집 1번을 같이 쓰도록).
    - 기본(인자 없음): 실제 브라우저 수집 + 정적 따라가기.
    - fetch만 넘기면: 브라우저 없이 정적 수집만 (네트워크 없는 테스트용).
    """
    if page is None:
        if fetch is None and browser is None:
            page = collect(url)
        else:
            page = collect(url, fetch=fetch or default_fetch, browser=browser)
    if not page.sources:
        return CheckResult(item_id, Status.UNKNOWN, list(page.problems))
    result = scan_texts(page.sources)
    if not page.problems:
        return result
    # 받은 자료에서 키를 찾았으면 실패 확정. 못 찾았으면 못 받은 JS에 있을 수 있으므로 확인 불가.
    status = Status.FAIL if result.status is Status.FAIL else Status.UNKNOWN
    return CheckResult(item_id, status, result.evidence + page.problems)

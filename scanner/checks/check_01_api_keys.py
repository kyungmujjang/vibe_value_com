"""점검 항목 1: OpenAI·Anthropic API 키가 HTML/JS에 노출되어 있는지 탐지한다.

- 순수 함수 `scan_texts`는 네트워크 없이 문자열만 검사한다 (테스트 대상).
- `check`는 `scanner.collect`로 모은 같은 사이트의 HTML·JS(실제 브라우저가 받은 것 + 글자로 따라간 것)를 `scan_texts`에 넘긴다.
- 상태: 키 발견 → 실패 / 키 없음 + 모든 자료 수집 성공 → 통과 /
  키 없음 + HTML이나 JS를 하나라도 못 받음 → 확인 불가.
- 키 전체 값은 어디에도 저장·출력하지 않는다. 앞 10자 + "..."만 남긴다.
"""
from __future__ import annotations

import hashlib
import re
from typing import Callable, Iterable, Optional

from scanner.collect import Fetch, PageSources, collect, default_fetch
from scanner.result import CheckResult, Status

ITEM_ID = 1
MASK_LEN = 10

# 키 앞에 영숫자·_·- 가 붙어 있으면 다른 단어의 일부("task-..." 등)이므로 제외한다.
_BOUNDARY = r"(?<![A-Za-z0-9_-])"

PATTERNS: dict[str, re.Pattern[str]] = {
    # Anthropic 키를 먼저 검사한다.
    "Anthropic 키": re.compile(_BOUNDARY + r"sk-ant-[A-Za-z0-9_-]{20,}"),
    # (?!ant-) : sk-ant- 로 시작하는 Anthropic 키가 OpenAI 키로 중복 판정되는 문제를 막는다.
    # 접두어: sk-(예전 형식), sk-proj-(프로젝트), sk-svcacct-(서비스 계정), sk-admin-(관리자).
    # 몸통 문자 집합에 '-'가 있어 접두어 목록은 문서용이며, 목록에 없는 새 접두어도 잡힌다.
    "OpenAI 키": re.compile(
        _BOUNDARY + r"sk-(?!ant-)(?:(?:proj|svcacct|admin)-)?[A-Za-z0-9_-]{20,}"
    ),
}


def mask(secret: str) -> str:
    return secret[:MASK_LEN] + "..."


def _fingerprint(secret: str) -> str:
    """중복 판정용 지문. 마스킹 값(앞 10자)은 sk-proj- 키끼리 겹치기 쉬워서 쓰지 않는다.
    지문은 이 함수 안에서만 쓰고 결과에는 넣지 않는다."""
    return hashlib.sha256(secret.encode()).hexdigest()


def scan_texts(sources: Iterable[tuple[str, str]]) -> CheckResult:
    """sources: (출처 이름, 내용) 목록. 발견된 키를 마스킹해 근거로 담는다.

    같은 키는 파일이 달라도 1건으로 보고하고, 발견된 위치를 모두 나열한다.
    """
    found: dict[str, tuple[str, str, list[str]]] = {}  # 지문 → (종류, 마스킹 값, 위치들)
    for origin, text in sources:
        for name, pattern in PATTERNS.items():
            for m in pattern.finditer(text):
                fp = _fingerprint(m.group(0))
                if fp not in found:
                    found[fp] = (name, mask(m.group(0)), [])  # 전체 값은 여기서 버린다
                origins = found[fp][2]
                if origin not in origins:
                    origins.append(origin)
    evidence = [
        f"{name} 노출: {masked} (위치: {', '.join(origins)})"
        for name, masked, origins in found.values()
    ]
    return CheckResult(ITEM_ID, Status.FAIL if evidence else Status.PASS, evidence)


def check(
    url: str,
    fetch: Optional[Fetch] = None,
    browser: Optional[Callable[[str], PageSources]] = None,
) -> CheckResult:
    """URL에서 브라우저로 내려오는 HTML·JS를 모아 검사한다 (`scanner.collect.collect`).

    - 기본(인자 없음): 실제 브라우저 수집 + 정적 따라가기.
    - fetch만 넘기면: 브라우저 없이 정적 수집만 (네트워크 없는 테스트용).
    """
    if fetch is None and browser is None:
        page = collect(url)
    else:
        page = collect(url, fetch=fetch or default_fetch, browser=browser)
    if not page.sources:
        return CheckResult(ITEM_ID, Status.UNKNOWN, page.problems)
    result = scan_texts(page.sources)
    if not page.problems:
        return result
    # 받은 자료에서 키를 찾았으면 실패가 확정. 못 찾았으면 못 받은 JS에 있을 수 있으므로 확인 불가.
    status = Status.FAIL if result.status is Status.FAIL else Status.UNKNOWN
    return CheckResult(ITEM_ID, status, result.evidence + page.problems)

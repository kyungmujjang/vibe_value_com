"""점검 항목 1: OpenAI·Anthropic API 키가 HTML/JS에 노출되어 있는지 탐지한다.

- 순수 함수 `scan_texts`는 네트워크 없이 문자열만 검사한다 (테스트 대상).
- `check`는 URL에서 HTML과 <script src> JS를 받아 `scan_texts`에 넘긴다.
- 상태: 키 발견 → 실패 / 키 없음 + 모든 자료 수집 성공 → 통과 /
  키 없음 + HTML이나 JS를 하나라도 못 받음 → 확인 불가.
- 키 전체 값은 어디에도 저장·출력하지 않는다. 앞 10자 + "..."만 남긴다.
"""
from __future__ import annotations

import re
from typing import Callable, Iterable
from urllib.parse import urljoin

from scanner.result import CheckResult, Status

ITEM_ID = 1
MASK_LEN = 10

# 키 앞에 영숫자·_·- 가 붙어 있으면 다른 단어의 일부("task-..." 등)이므로 제외한다.
_BOUNDARY = r"(?<![A-Za-z0-9_-])"

PATTERNS: dict[str, re.Pattern[str]] = {
    # Anthropic 키를 먼저 검사한다.
    "Anthropic 키": re.compile(_BOUNDARY + r"sk-ant-[A-Za-z0-9_-]{20,}"),
    # (?!ant-) : sk-ant- 로 시작하는 Anthropic 키가 OpenAI 키로 중복 판정되는 문제를 막는다.
    "OpenAI 키": re.compile(_BOUNDARY + r"sk-(?!ant-)(?:proj-)?[A-Za-z0-9_-]{20,}"),
}

_SCRIPT_SRC = re.compile(r"""<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']""", re.IGNORECASE)


def mask(secret: str) -> str:
    return secret[:MASK_LEN] + "..."


def scan_texts(sources: Iterable[tuple[str, str]]) -> CheckResult:
    """sources: (출처 이름, 내용) 목록. 발견된 키를 마스킹해 근거로 담는다."""
    evidence: list[str] = []
    seen: set[tuple[str, str]] = set()
    for origin, text in sources:
        for name, pattern in PATTERNS.items():
            for m in pattern.finditer(text):
                masked = mask(m.group(0))  # 전체 값은 여기서 바로 버린다
                key = (masked, origin)
                if key in seen:
                    continue
                seen.add(key)
                evidence.append(f"{name} 노출: {masked} (위치: {origin})")
    return CheckResult(ITEM_ID, Status.FAIL if evidence else Status.PASS, evidence)


def extract_script_srcs(html: str) -> list[str]:
    return _SCRIPT_SRC.findall(html)


def _default_fetch(url: str) -> str:
    import requests

    resp = requests.get(url, timeout=10)
    resp.raise_for_status()
    return resp.text


def check(url: str, fetch: Callable[[str], str] = _default_fetch) -> CheckResult:
    """URL의 HTML과 외부 JS를 받아 검사한다. fetch는 테스트에서 가짜로 바꿀 수 있다."""
    try:
        html = fetch(url)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"HTML 수집 실패: {url} ({type(e).__name__})"])

    sources: list[tuple[str, str]] = [(url, html)]
    skipped: list[str] = []
    for src in dict.fromkeys(extract_script_srcs(html)):  # 순서 유지 중복 제거
        js_url = urljoin(url, src)
        try:
            sources.append((js_url, fetch(js_url)))
        except Exception as e:  # 한 파일 실패가 전체 점검을 멈추지 않게
            skipped.append(f"JS 수집 실패: {js_url} ({type(e).__name__})")

    result = scan_texts(sources)
    if not skipped:
        return result
    # 받은 자료에서 키를 찾았으면 실패가 확정. 못 찾았으면 못 받은 JS에 있을 수 있으므로 확인 불가.
    status = Status.FAIL if result.status is Status.FAIL else Status.UNKNOWN
    return CheckResult(ITEM_ID, status, result.evidence + skipped)

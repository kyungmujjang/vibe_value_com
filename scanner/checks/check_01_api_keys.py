"""점검 항목 1: AI·개발 서비스 키 노출 (OpenAI·Anthropic + 2026-11-26부터 GitHub·GitLab·AWS·Slack·Discord·Telegram·Hugging Face).

- 2026-11-26 범위 확대(사용자 결정): 혼자 쓰는 자동화 스크립트에 흔한 범용 비밀값을 넣었다. 항목 번호를 늘리지 않고 1번 범위를 넓힘.
  새 종류는 형식이 분명한 것만 (Google `AIza…`는 Firebase 웹 공개 키와 구분이 안 돼 넣지 않음). 자리표시 값(your·example·xxxx 등)은 새 종류에서만 제외
  (기존 OpenAI 규칙에 넣으면 정답지 1호의 가짜 키가 걸러짐).

- 순수 함수 `scan_texts`는 네트워크 없이 문자열만 검사한다 (테스트 대상).
- `check`는 `scanner.collect`로 모은 같은 사이트의 HTML·JS(실제 브라우저가 받은 것 + 글자로 따라간 것)를 `scan_texts`에 넘긴다.
- 상태: 키 발견 → 실패 / 키 없음 + 모든 자료 수집 성공 → 통과 /
  키 없음 + HTML이나 JS를 하나라도 못 받음 → 확인 불가.
- 키 전체 값은 어디에도 저장·출력하지 않는다. 앞 10자 + "..."만 남긴다.
"""
from __future__ import annotations

import re
from typing import Callable, Iterable, Optional

from scanner.checks._secrets import Findings, mask, run_on_url
from scanner.collect import Fetch, PageSources
from scanner.result import CheckResult

__all__ = ["ITEM_ID", "PATTERNS", "EXTRA_PATTERNS", "check", "mask", "scan_texts"]

ITEM_ID = 1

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

# 2026-11-26 추가: 범용 서비스 비밀값 (자리표시 값 제외 대상)
EXTRA_PATTERNS: dict[str, re.Pattern[str]] = {
    "GitHub 토큰": re.compile(_BOUNDARY + r"(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})"),
    "GitLab 토큰": re.compile(_BOUNDARY + r"glpat-[A-Za-z0-9_-]{20,}"),
    "AWS 접근 키": re.compile(r"(?<![A-Z0-9])(?:AKIA|ASIA)[0-9A-Z]{16}(?![0-9A-Z])"),
    "Slack 토큰": re.compile(_BOUNDARY + r"xox[abposr]-[A-Za-z0-9-]{10,}"),
    "Slack 웹훅": re.compile(r"https://hooks\.slack\.com/services/T[A-Z0-9]{6,}/B[A-Z0-9]{6,}/[A-Za-z0-9]{20,}"),
    "Discord 웹훅": re.compile(r"https://(?:ptb\.|canary\.)?discord(?:app)?\.com/api/webhooks/\d{15,}/[A-Za-z0-9_-]{50,}"),
    "Discord 봇 토큰": re.compile(_BOUNDARY + r"[MNO][A-Za-z0-9_-]{23,27}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27,40}(?![A-Za-z0-9_-])"),
    "Telegram 봇 토큰": re.compile(r"(?<![0-9])\d{8,10}:AA[A-Za-z0-9_-]{33}(?![A-Za-z0-9_-])"),
    "Hugging Face 토큰": re.compile(_BOUNDARY + r"hf_[A-Za-z0-9]{34,}"),
}
_PLACEHOLDER = re.compile(r"your|example|placeholder|sample|dummy|changeme|xxxx|0000000|\*\*\*|<|\$\{", re.IGNORECASE)


def _placeholder(value: str) -> bool:
    return bool(_PLACEHOLDER.search(value)) or len(set(value[-12:])) <= 2  # 끝이 같은 글자 반복


def scan_texts(sources: Iterable[tuple[str, str]], found: Optional[Findings] = None) -> CheckResult:
    """sources: (출처 이름, 내용) 목록. 발견된 키를 마스킹해 근거로 담는다.

    같은 키는 파일이 달라도 1건으로 보고하고, 발견된 위치를 모두 나열한다.
    """
    found = Findings() if found is None else found  # 4번 git 기록 비교는 밖에서 넘겨 지문을 모음
    for origin, text in sources:
        for name, pattern in PATTERNS.items():
            for m in pattern.finditer(text):
                found.add(name, m.group(0), origin)
        for name, pattern in EXTRA_PATTERNS.items():
            for m in pattern.finditer(text):
                if not _placeholder(m.group(0)):
                    found.add(name, m.group(0), origin)
    return found.result(ITEM_ID)


def check(
    url: str,
    fetch: Optional[Fetch] = None,
    browser: Optional[Callable[[str], PageSources]] = None,
    page: Optional[PageSources] = None,
) -> CheckResult:
    """배포 주소 점검. 상태 규칙과 인자 뜻은 `scanner.checks._secrets.run_on_url`."""
    return run_on_url(ITEM_ID, scan_texts, url, fetch, browser, page)

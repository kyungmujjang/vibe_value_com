"""점검 항목 17: 에러에 내부 정보 노출.

실패 조건 (CLAUDE.md): 없는 경로·잘못된 입력의 응답에 스택(`at … (file:`, `Traceback`),
서버 경로(`/var/task`, `/home/`, `C:\\`), DB 오류 문구가 있음. 요청 ID(iad1::…)는 제외.

요청 두 종류:
1. 없는 경로 (`/vibe-value-404-check`, `/api/vibe-value-404-check`) — 주소를 잘못 친 것과 같은 요청이라 누구나.
2. 잘못된 입력 — 화면 JS가 부르는 같은 사이트 `/api/...` 주소를 찾아 GET으로 이상한 값을 넣는다.
   남의 서버에 탐색용 입력을 보내는 일이라 **소유 인증 증표가 있을 때만** 보낸다.
   GET만 쓴다 (POST는 데이터 변경·상대 AI 비용이 생길 수 있음. 7호 /api/chat).
   증표가 없으면 이 세부 점검만 미점검으로 근거에 적고, 1번 결과로 판정한다.

- 응답 본문이 첫 화면과 같으면(단일 페이지 앱의 대체 응답) 검사하지 않는다 (첫 화면의 "/home/" 링크 등 오탐 방지).
- 모든 요청이 연결 실패면 확인 불가.
"""
from __future__ import annotations

import html
import re
from typing import Optional
from urllib.parse import quote, urlsplit

from scanner.collect import PageSources, collect_static
from scanner.http import Request, Response, default_request
from scanner.ownership import OwnershipProof, is_verified
from scanner.result import CheckResult, Status

ITEM_ID = 17
MISSING_PATHS = ("/vibe-value-404-check", "/api/vibe-value-404-check")
BAD_VALUE = "vibe_value_invalid"
MAX_API_PROBES = 10
INPUT_NOT_VERIFIED = "잘못된 입력 세부 점검: 소유 인증 전이라 API에 요청하지 않음 (미점검)"

LEAK_PATTERNS: dict[str, re.Pattern[str]] = {
    "스택 추적": re.compile(
        r"\bat [^\n()]{0,120}\((?:file://|/|[A-Za-z]:\\|node:)[^)\n]*:\d+:\d+\)"
        r"|\bat (?:file://|/)[^\s)]+:\d+:\d+"
        r"|Traceback \(most recent call last\)"
        r"|File \"[^\"\n]+\", line \d+"
    ),
    "서버 경로": re.compile(
        r"/var/(?:task|www)/[\w./-]+"
        r"|/(?:home|Users)/[\w.-]+/[\w./-]*\.(?:js|mjs|cjs|ts|py|rb|php|go|java)\b"
        r"|[A-Za-z]:\\(?:Users|inetpub|Program Files|projects?|src|app)\\[^\s\"'<>]+"
    ),
    "DB 오류 문구": re.compile(
        r"SQLSTATE\[?\w*|syntax error at or near|relation \"[^\"]+\" does not exist"
        r"|You have an error in your SQL syntax|\bORA-\d{5}\b|\bSQLITE_[A-Z]+\b"
        r"|\bER_[A-Z_]+\b|MongoServerError|PrismaClient\w*Error|duplicate key value violates",
    ),
}

# 화면 JS에서 같은 사이트 API 주소: fetch(`/api/booths?day=${x}`), axios.get("/api/notices")
_API_REF = re.compile(r"""["'`](/api/[^"'`\s]*)["'`]""")
_TEMPLATE = re.compile(r"\$\{[^}]*\}")


def find_leaks(text: str) -> list[str]:
    text = html.unescape(text)
    found = []
    for name, pattern in LEAK_PATTERNS.items():
        m = pattern.search(text)
        if m:
            snippet = m.group(0)[:80]
            found.append(f"{name}: {snippet}")
    return found


def api_probe_urls(page: PageSources, base: str) -> list[str]:
    """화면 JS에서 찾은 /api/ 주소마다 잘못된 값을 넣은 GET 주소를 만든다."""
    urls: list[str] = []
    for _, text in page.sources:
        for m in _API_REF.finditer(text):
            ref = m.group(1)
            path, _, query = ref.partition("?")
            path = _TEMPLATE.sub(BAD_VALUE, path)
            names = [kv.split("=", 1)[0] for kv in query.split("&") if kv.split("=", 1)[0]]
            names = [n for n in names if not _TEMPLATE.search(n)] or ["id"]
            q = "&".join(f"{quote(n)}={BAD_VALUE}" for n in dict.fromkeys(names))
            u = f"{base}{path}?{q}"
            if u not in urls:
                urls.append(u)
    return urls[:MAX_API_PROBES]


def check(
    url: str,
    proof: Optional[OwnershipProof] = None,
    request: Optional[Request] = None,
    page: Optional[PageSources] = None,
    **_: object,
) -> CheckResult:
    request = request or default_request
    p = urlsplit(url)
    base = f"{p.scheme}://{p.netloc}"
    notes: list[str] = []

    home_text = None
    if page is not None and page.sources:
        home_text = dict(page.sources).get(url)
    if home_text is None:
        try:
            home_text = request(url).text
        except Exception:
            home_text = None

    targets = [base + m for m in MISSING_PATHS]
    if is_verified(proof, url):  # 탐색용 입력은 증표가 있을 때만
        if page is None:
            page = collect_static(url)
        targets += api_probe_urls(page, base)
    else:
        notes.append(INPUT_NOT_VERIFIED)

    problems, failed = [], []
    for target in targets:
        try:
            resp: Response = request(target)
        except Exception as e:
            failed.append(f"{target} 요청 실패 ({type(e).__name__})")
            continue
        if home_text is not None and resp.text == home_text:
            continue
        for leak in find_leaks(resp.text):
            problems.append(f"{urlsplit(target).path}{'?' + urlsplit(target).query if urlsplit(target).query else ''} → HTTP {resp.status}, {leak}")
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems + failed)
    if len(failed) == len(targets):
        return CheckResult(ITEM_ID, Status.UNKNOWN, failed)
    if failed:
        return CheckResult(ITEM_ID, Status.UNKNOWN, failed + notes)
    return CheckResult(ITEM_ID, Status.PASS, [f"요청 {len(targets)}개 응답에 내부 정보 없음"] + notes)

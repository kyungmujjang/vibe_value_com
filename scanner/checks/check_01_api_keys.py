"""점검 항목 1: OpenAI·Anthropic API 키가 HTML/JS에 노출되어 있는지 탐지한다.

- 순수 함수 `scan_texts`는 네트워크 없이 문자열만 검사한다 (테스트 대상).
- `check`는 URL에서 HTML과 그 페이지가 부르는 같은 사이트의 JS(script src, modulepreload, import)를 받아 `scan_texts`에 넘긴다.
- 상태: 키 발견 → 실패 / 키 없음 + 모든 자료 수집 성공 → 통과 /
  키 없음 + HTML이나 JS를 하나라도 못 받음 → 확인 불가.
- 키 전체 값은 어디에도 저장·출력하지 않는다. 앞 10자 + "..."만 남긴다.
"""
from __future__ import annotations

import hashlib
import re
from typing import Callable, Iterable
from urllib.parse import urljoin, urlsplit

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

_SCRIPT_SRC = re.compile(r"""<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']""", re.IGNORECASE)
_LINK_TAG = re.compile(r"<link\b[^>]*>", re.IGNORECASE)
_ATTR = re.compile(r"""\b(rel|href|as)\s*=\s*["']([^"']*)["']""", re.IGNORECASE)
# JS 안에서 다른 JS를 부르는 경로: 상대 경로("./x.js", "../x.js")와 Vite 묶음 목록("assets/x.js").
# 아무 문자열이나 따라가지 않도록 이 두 형태만 본다.
_JS_REF = re.compile(r"""["'`]((?:\.{1,2}/|assets/)[^"'`\s]+?\.m?js)["'`]""")
MAX_JS_FILES = 50  # 한 페이지에서 받을 JS 파일 수 상한 (점검 비용·시간 제한)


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


def extract_script_srcs(html: str) -> list[str]:
    """HTML이 직접 부르는 JS: <script src>, <link rel="modulepreload">, <link rel="preload" as="script">."""
    srcs = _SCRIPT_SRC.findall(html)
    for tag in _LINK_TAG.findall(html):
        attrs = {k.lower(): v for k, v in _ATTR.findall(tag)}
        rel = attrs.get("rel", "").lower().split()
        if attrs.get("href") and ("modulepreload" in rel or ("preload" in rel and attrs.get("as", "").lower() == "script")):
            srcs.append(attrs["href"])
    return srcs


def extract_js_imports(js: str) -> list[str]:
    """JS가 부르는 다른 JS 경로 (import ... from, import(), Vite 묶음 목록)."""
    return _JS_REF.findall(js)


def _resolve_js_ref(ref: str, js_url: str, page_url: str) -> str:
    # "./x.js"·"../x.js"는 부른 JS 기준, "assets/x.js"(Vite 묶음 목록)는 사이트 루트 기준
    if ref.startswith("."):
        return urljoin(js_url, ref)
    return urljoin(page_url, "/" + ref)


def _same_site(a: str, b: str) -> bool:
    return urlsplit(a).netloc == urlsplit(b).netloc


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
    # 같은 사이트의 JS만 따라간다 (남의 사이트에는 요청하지 않음). 순서 유지 + 중복 제거.
    queue = [urljoin(url, src) for src in extract_script_srcs(html)]
    seen: set[str] = set()
    while queue and len(seen) < MAX_JS_FILES:
        js_url = queue.pop(0)
        if js_url in seen or not _same_site(js_url, url):
            continue
        seen.add(js_url)
        try:
            js = fetch(js_url)
        except Exception as e:  # 한 파일 실패가 전체 점검을 멈추지 않게
            skipped.append(f"JS 수집 실패: {js_url} ({type(e).__name__})")
            continue
        sources.append((js_url, js))
        queue.extend(_resolve_js_ref(ref, js_url, url) for ref in extract_js_imports(js))
    if queue and len(seen) >= MAX_JS_FILES:
        skipped.append(f"JS 파일이 {MAX_JS_FILES}개를 넘어 나머지는 점검하지 않음")

    result = scan_texts(sources)
    if not skipped:
        return result
    # 받은 자료에서 키를 찾았으면 실패가 확정. 못 찾았으면 못 받은 JS에 있을 수 있으므로 확인 불가.
    status = Status.FAIL if result.status is Status.FAIL else Status.UNKNOWN
    return CheckResult(ITEM_ID, status, result.evidence + skipped)

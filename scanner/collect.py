"""배포 주소에서 브라우저로 내려오는 글자 자료(HTML·JS)를 모으는 공통 함수.

키 점검 항목(1·2·3번 등)은 모두 이 함수로 모은 자료를 검사한다.

왜 브라우저가 필요한가 (2026-11-25, 맞후임 앱에서 발견):
  `s.src = "js/" + name + ".js"`처럼 JS 파일 이름을 실행 중에 만들어 부르는 앱은
  HTML·JS 글자만 읽어서는 파일 목록을 알 수 없다. 정규식 수집은 37개 중 2개만 읽고 "통과"를 냈다.
  → 실제 브라우저로 열어 요청 기록에서 JS를 받고, 그 위에 글자 따라가기(정적 수집)를 더한다.

상태 규칙: 수집 문제(problems)가 하나라도 있으면 점검 항목은 "확인 불가"로 둔다
(키를 찾았으면 실패). 브라우저를 띄우지 못한 것도 수집 문제다 — 정적 수집만으로는 동적 로딩을 못 보므로.

남의 사이트에는 요청하지 않는다: 정적 수집은 같은 사이트만 따라가고,
브라우저도 같은 사이트가 아닌 요청은 보내기 전에 막는다.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

import re
from dataclasses import dataclass, field
from typing import Callable, Optional
from urllib.parse import urljoin, urlsplit

# 봇 차단(Cloudflare 1010 등)을 피하려고 정적 수집과 브라우저 모두 같은 일반 브라우저 이름을 쓴다.
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
MAX_JS_FILES = 150  # 반드시 받아야 하는 JS 상한 (2026-11-27 50 → 150: 묶지 않은 ES 모듈 97개 앱 atelierlaunch.kr에서 키 항목이 확인 불가)
NETWORKIDLE_MS = 8000  # 브라우저 수집에서 요청이 잦아들기를 기다리는 최대 시간
FETCH_WORKERS = 6  # 한 사이트에 동시에 받는 파일 수 (일반 브라우저와 비슷하게)
MAX_OPTIONAL_FILES = 20  # 글자 속 "js/x.js" 같은 추정 경로 상한 (없으면 조용히 넘어감)
BROWSER_SETTLE_MS = 3000  # 요청이 잦아든 뒤 더 기다리는 시간 (늦게 부르는 JS 대비)

_SCRIPT_SRC = re.compile(r"""<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']""", re.IGNORECASE)
_LINK_TAG = re.compile(r"<link\b[^>]*>", re.IGNORECASE)
_ATTR = re.compile(r"""\b(rel|href|as)\s*=\s*["']([^"']*)["']""", re.IGNORECASE)
# JS 안에서 다른 JS를 부르는 확실한 경로: 상대 경로("./x.js", "../x.js")와 Vite 묶음 목록("assets/x.js").
_JS_REF = re.compile(r"""["'`]((?:\.{1,2}/|assets/)[^"'`\s]+?\.m?js)["'`]""")
# 추정 경로: 따옴표 안의 "js/data.js", "sw.js", "/static/app.js" 같은 것.
# 대체 파일(서버가 안 될 때만 쓰는 data.js)이나 서비스 워커처럼 화면을 열어도 안 불리는 파일을 잡는다.
# 실제로 없는 경로일 수 있으므로 못 받아도 수집 문제로 치지 않는다.
_OPTIONAL_REF = re.compile(r"""["'`]((?:/|[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\.m?js)["'`]""")
# Cloudflare 등이 자동 요청을 막을 때의 응답 본문
_BLOCKED_BODY = re.compile(r"error code: 10\d\d|cf-chl|Attention Required!|Just a moment\.\.\.", re.IGNORECASE)

Fetch = Callable[[str], str]


class BlockedError(Exception):
    """사이트가 자동 요청을 막음. 리포트에 '수집 차단'으로 따로 쓴다."""


@dataclass
class PageSources:
    url: str
    sources: list[tuple[str, str]] = field(default_factory=list)  # (출처 주소, 내용)
    problems: list[str] = field(default_factory=list)  # 수집 실패 사유

    def has(self, url: str) -> bool:
        return any(u == url for u, _ in self.sources)

    def add(self, url: str, text: str) -> None:
        if not self.has(url):
            self.sources.append((url, text))


def same_site(a: str, b: str) -> bool:
    return urlsplit(a).netloc == urlsplit(b).netloc


def default_fetch(url: str, timeout: float = 10) -> str:
    import requests

    from scanner.netguard import check_url

    # 이동(3xx)은 직접 따라가며 매번 내부망 검사를 한다 (requests가 알아서 따라가면 검사를 건너뜀)
    for _ in range(5):
        check_url(url)
        resp = requests.get(url, timeout=timeout, headers={"User-Agent": USER_AGENT}, allow_redirects=False)
        if resp.status_code not in (301, 302, 303, 307, 308) or not resp.headers.get("location"):
            break
        url = urljoin(url, resp.headers["location"])
    if resp.status_code in (403, 429, 503) and _BLOCKED_BODY.search(resp.text[:2000]):
        raise BlockedError(f"사이트가 자동 요청을 막음 (HTTP {resp.status_code})")
    resp.raise_for_status()
    from scanner.http import body_encoding

    try:
        return resp.content.decode(body_encoding(resp.headers.get("content-type", ""), resp.content), errors="replace")
    except LookupError:
        return resp.content.decode("utf-8", errors="replace")


def _reason(e: Exception) -> str:
    return str(e) if isinstance(e, BlockedError) else type(e).__name__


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


def extract_optional_refs(text: str) -> list[str]:
    """글자 속 JS 경로처럼 보이는 문자열 (추정). 확실한 경로(./, assets/)는 뺀다."""
    return [r for r in _OPTIONAL_REF.findall(text) if not r.startswith(".") and not r.startswith("assets/")]


def _resolve_js_ref(ref: str, js_url: str, page_url: str) -> str:
    # "./x.js"·"../x.js"는 부른 JS 기준, "assets/x.js"(Vite 묶음 목록)는 사이트 루트 기준
    if ref.startswith("."):
        return urljoin(js_url, ref)
    return urljoin(page_url, "/" + ref)


def follow_static(page: PageSources, fetch: Fetch) -> PageSources:
    """page에 이미 있는 자료에서 출발해 글자로 찾을 수 있는 같은 사이트 JS를 더 받는다."""
    url = page.url
    required: list[str] = []
    optional: list[str] = []

    def scan(origin: str, text: str) -> None:
        if origin == url:
            required.extend(urljoin(url, s) for s in extract_script_srcs(text))
        else:
            required.extend(_resolve_js_ref(r, origin, url) for r in extract_js_imports(text))
        # 추정 경로는 페이지 기준 (document.createElement("script").src = "js/x.js"는 페이지 주소 기준)
        optional.extend(urljoin(url, r) for r in extract_optional_refs(text))

    for origin, text in list(page.sources):
        scan(origin, text)

    seen = {u for u, _ in page.sources}

    def take(queue: list[str], room: int) -> list[str]:
        batch: list[str] = []
        while queue and len(batch) < room:
            js_url = queue.pop(0)
            if js_url in seen or not same_site(js_url, url):
                continue
            seen.add(js_url)
            batch.append(js_url)
        return batch

    def get_all(batch: list[str]) -> list[tuple[str, Optional[str], Optional[Exception]]]:
        """한 단계에서 찾은 파일을 동시에 받는다 (브라우저처럼 한 사이트에 최대 FETCH_WORKERS개).
        결과는 찾은 순서대로 돌려준다 → 같은 사이트면 같은 순서(재현성). 2026-11-27: 화면을 27개로 나눈 앱(ridm.ai)을
        하나씩 받다가 무료 점검 9초 마감에 걸려 키 항목이 전부 확인 불가 → 점수 7점이 나왔음."""
        def one(u: str):
            try:
                return u, fetch(u), None
            except Exception as e:  # 한 파일 실패가 전체 점검을 멈추지 않게
                return u, None, e
        if len(batch) == 1:
            return [one(batch[0])]
        with ThreadPoolExecutor(max_workers=FETCH_WORKERS) as ex:
            return list(ex.map(one, batch))

    fetched_required = 0
    while required and fetched_required < MAX_JS_FILES:
        batch = take(required, MAX_JS_FILES - fetched_required)
        if not batch:
            break
        fetched_required += len(batch)
        for js_url, js, err in get_all(batch):
            if err is not None:
                page.problems.append(f"JS 수집 실패: {js_url} ({_reason(err)})")
                continue
            page.add(js_url, js)
            scan(js_url, js)
    if required and fetched_required >= MAX_JS_FILES and any(u not in seen and same_site(u, url) for u in required):
        page.problems.append(f"JS 파일이 {MAX_JS_FILES}개를 넘어 나머지는 점검하지 않음")

    batch = take(optional, MAX_OPTIONAL_FILES)
    for js_url, js, err in get_all(batch) if batch else []:
        # 추정 경로라 없을 수 있음. SPA는 없는 주소에도 첫 화면 HTML을 돌려준다 → JS가 아니면 버린다
        if err is not None or js.lstrip()[:1] == "<":
            continue
        page.add(js_url, js)
    return page


def collect_static(url: str, fetch: Fetch = default_fetch) -> PageSources:
    """브라우저 없이 글자만 따라가는 수집. 동적 로딩은 못 본다 (테스트·대체용)."""
    page = PageSources(url)
    try:
        page.add(url, fetch(url))
    except Exception as e:
        page.problems.append(f"HTML 수집 실패: {url} ({_reason(e)})")
        return page
    return follow_static(page, fetch)


def collect_browser(url: str, settle_ms: int = BROWSER_SETTLE_MS) -> PageSources:
    """실제 브라우저로 열고, 같은 사이트에서 받은 HTML·JS 응답을 모은다."""
    from playwright.sync_api import sync_playwright

    page_src = PageSources(url)
    pending: list = []  # (주소, 응답) — 본문은 페이지를 닫기 전에 읽는다
    failed: list[str] = []

    def is_script(req) -> bool:
        return req.resource_type == "script" or urlsplit(req.url).path.endswith((".js", ".mjs"))

    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            ctx = browser.new_context(user_agent=USER_AGENT, viewport={"width": 390, "height": 844})
            # 남의 사이트에는 요청을 보내지 않는다 (data:·blob:은 네트워크 요청이 아님)
            from scanner.netguard import browser_allows

            ctx.route("**/*", lambda route: route.continue_()
                      if (same_site(route.request.url, url) or not route.request.url.startswith("http"))
                      and browser_allows(route.request.url)
                      else route.abort())
            tab = ctx.new_page()
            tab.on("response", lambda r: pending.append(r) if is_script(r.request) else None)
            tab.on("requestfailed", lambda r: failed.append(r.url)
                   if is_script(r) and same_site(r.url, url) else None)
            # 화면이 열리면(load) 시작하고, 요청이 잦아들기(networkidle)는 최대 NETWORKIDLE_MS만 기다린다.
            # 실시간 연결·주기 요청이 있는 사이트는 networkidle에 도달하지 않음 (9호 Firestore, 2026-11-27 atelierlaunch.kr:
            # 전에는 networkidle 30초 시간 초과 = 열기 실패 → 키 항목 확인 불가)
            try:
                main = tab.goto(url, wait_until="load", timeout=30000)
            except Exception as e:
                page_src.problems.append(f"브라우저로 열기 실패: {url} ({type(e).__name__})")
                return page_src
            try:
                tab.wait_for_load_state("networkidle", timeout=NETWORKIDLE_MS)
            except Exception:
                pass  # 계속 요청하는 사이트 — 아래 고정 대기 후 지금까지 받은 것으로 진행
            tab.wait_for_timeout(settle_ms)
            if main is None or main.status >= 400:
                status = main.status if main else "응답 없음"
                body = main.text() if main else ""
                if _BLOCKED_BODY.search(body[:2000]):
                    page_src.problems.append(f"HTML 수집 실패: 사이트가 자동 요청을 막음 (HTTP {status})")
                else:
                    page_src.problems.append(f"HTML 수집 실패: {url} (HTTP {status})")
                return page_src
            page_src.add(url, main.text())
            for r in pending:
                if not same_site(r.url, url) or page_src.has(r.url):
                    continue
                if r.status >= 400:
                    page_src.problems.append(f"JS 수집 실패: {r.url} (HTTP {r.status})")
                    continue
                try:
                    page_src.add(r.url, r.text())
                except Exception as e:
                    page_src.problems.append(f"JS 수집 실패: {r.url} ({type(e).__name__})")
            for u in dict.fromkeys(failed):
                if not page_src.has(u):
                    page_src.problems.append(f"JS 수집 실패: {u} (요청 실패)")
        finally:
            browser.close()
    return page_src


def collect(
    url: str,
    fetch: Fetch = default_fetch,
    browser: Optional[Callable[[str], PageSources]] = collect_browser,
) -> PageSources:
    """브라우저 수집 + 정적 따라가기. browser=None이면 정적 수집만 (테스트용)."""
    if browser is None:
        return collect_static(url, fetch)
    try:
        page = browser(url)
    except Exception as e:  # 브라우저가 없거나 뜨지 않음 → 동적 로딩을 못 보므로 수집 문제
        page = collect_static(url, fetch)
        page.problems.append(f"브라우저 수집 실패 ({type(e).__name__}): 실행 중에 불리는 JS는 점검하지 못함")
        return page
    if not page.has(url):  # HTML도 못 받았으면 더 따라갈 곳이 없다
        return page
    return follow_static(page, fetch)

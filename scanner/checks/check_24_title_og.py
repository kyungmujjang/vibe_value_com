"""점검 항목 24: 기본값 제목·공유 미리보기 없음.

실패 조건 (CLAUDE.md): 제목이 기본값(Vite App, React App, Create Next App, Document 등)이거나,
og 제목·이미지가 없거나, og 이미지가 열리지 않음.
- 카카오톡·SNS 미리보기 봇은 JS를 실행하지 않으므로 **받은 HTML 원문**의 `<title>`·`<meta property="og:…">`로 판정한다.
- og 이미지는 GET 1번으로 200 + `image/*`인지 본다. 이미지는 사이트 주인이 공유용으로 공개한 주소라,
  다른 사이트(CDN)에 있어도 미리보기 봇처럼 1번 받는다. 이동은 같은 이미지 서버 안에서만 따라간다.
- 상대 주소 og 이미지는 페이지 주소 기준으로 열어 보고, 열리면 통과 + "절대 주소 권장"을 근거에 남긴다.
"""
from __future__ import annotations

import html as html_lib
import re
from typing import Optional
from urllib.parse import urljoin, urlsplit

from scanner.collect import PageSources
from scanner.http import Request, default_request, get_same_site
from scanner.result import CheckResult, Status

ITEM_ID = 24

# 도구가 새 프로젝트에 넣는 기본 제목 (소문자 비교, 앞뒤 공백 무시)
DEFAULT_TITLES = frozenset({
    "", "vite app", "react app", "create next app", "document", "vite + react", "vite + react + ts",
    "vite + vue", "vite + vue + ts", "vite + svelte", "vite + svelte + ts", "vite + preact", "vite + lit",
    "vue app", "svelte app", "sveltekit app", "angular app", "lovable app", "lovable generated project",
    "my app", "my v0 project", "v0 app", "bolt app", "replit app", "untitled", "new project", "index",
})

_TITLE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
_META = re.compile(r"<meta\b[^>]*>", re.IGNORECASE)
_ATTR = re.compile(r"""([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))""")


def parse_head(html: str) -> tuple[Optional[str], dict[str, str]]:
    m = _TITLE.search(html)
    title = html_lib.unescape(m.group(1)).strip() if m else None
    og: dict[str, str] = {}
    for tag in _META.findall(html):
        attrs = {a.lower(): (v1 or v2 or v3) for a, v1, v2, v3 in _ATTR.findall(tag)}
        key = (attrs.get("property") or attrs.get("name") or "").lower()
        if key.startswith("og:") and key not in og:
            og[key] = html_lib.unescape(attrs.get("content", "")).strip()
    return title, og


def check(
    url: str,
    request: Optional[Request] = None,
    page: Optional[PageSources] = None,
    **_: object,
) -> CheckResult:
    request = request or default_request
    html = dict(page.sources).get(url) if page is not None else None
    if html is None:
        try:
            resp = get_same_site(url, request)
        except Exception as e:
            return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면을 받지 못함 ({type(e).__name__})"])
        if resp.status != 200:
            return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면 응답 HTTP {resp.status}"])
        html = resp.text

    title, og = parse_head(html)
    problems, notes = [], []
    if title is None:
        problems.append("<title> 없음")
    elif title.lower() in DEFAULT_TITLES:
        problems.append(f"제목이 기본값: {title!r}")
    if not og.get("og:title"):
        problems.append("og:title 없음 (공유 미리보기 제목)")
    image = og.get("og:image", "")
    unknown = None
    if not image:
        problems.append("og:image 없음 (공유 미리보기 이미지)")
    else:
        img_url = urljoin(url, image)
        if urlsplit(image).scheme not in ("http", "https"):
            notes.append(f"권장: og:image를 절대 주소로 ({image})")
        try:
            r = get_same_site(img_url, request)
            ctype = r.header("content-type").lower()
            if r.status != 200 or not ctype.startswith("image/"):
                problems.append(f"og:image가 열리지 않음: {img_url} (HTTP {r.status}, {ctype or '형식 없음'})")
        except Exception as e:
            unknown = f"og:image 요청 실패: {img_url} ({type(e).__name__})"
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems + ([unknown] if unknown else []) + notes)
    if unknown:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [unknown] + notes)
    return CheckResult(ITEM_ID, Status.PASS, [f"제목 {title!r}, og:title·og:image 있음"] + notes)


def check_html(html: str, where: str = "") -> CheckResult:
    """요청 없이 HTML 글자만: 기본 제목·og:title·og:image가 있는가 (코드 입력의 HTML 파일, 2026-11-27).
    og 이미지가 실제로 열리는지는 배포 주소 점검에서만 본다."""
    title, og = parse_head(html)
    at = f" ({where})" if where else ""
    problems = []
    if title is None:
        problems.append(f"<title> 없음{at}")
    elif title.lower() in DEFAULT_TITLES:
        problems.append(f"제목이 기본값: {title!r}{at}")
    if not og.get("og:title"):
        problems.append("og:title 없음 (공유 미리보기 제목)")
    if not og.get("og:image"):
        problems.append("og:image 없음 (공유 미리보기 이미지)")
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems)
    return CheckResult(ITEM_ID, Status.PASS, [f"제목 {title!r}, og:title·og:image 있음{at} — 이미지가 열리는지는 배포 주소 점검에서"])

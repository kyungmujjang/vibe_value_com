"""점검 항목 7: 관리자 기능 무인증.

실패 조건 (CLAUDE.md): `/admin` 등 관리 경로가 로그인 없이 관리 화면을 보여 줌.
**첫 화면과 내용이 같으면 제외** (단일 페이지 앱은 없는 주소에도 첫 화면을 돌려줌).

- 관리 경로 몇 개를 실제 브라우저로 열어 **화면에 그려진 글자**로 판정한다.
  단일 페이지 앱은 HTML 원문이 모든 주소에서 같고 JS가 주소별 화면을 그리므로 원문 비교로는 못 본다.
- 관리 화면으로 보는 조건 (모두 충족): HTTP 200 / 첫 화면과 글자가 다름 / 비밀번호 입력칸 없음(로그인 화면 아님) /
  "찾을 수 없음" 류 문구 없음 / 제목·화면 글자에 관리 단서(관리자, admin, dashboard, 대시보드 등).
- 주소를 잘못 친 것과 같은 일반 방문이라 소유 인증 없이 점검한다. 여는 주소는 `ADMIN_PATHS`뿐이다.
- 한계: 관리 단서 없는 관리 화면, 목록에 없는 경로(`/manage-2024` 등), 첫 화면 안의 숨은 관리 버튼은 못 찾는다.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable, Optional
from urllib.parse import urlsplit

from scanner.browser import NAV_TIMEOUT_MS, mobile_context
from scanner.result import CheckResult, Status

ITEM_ID = 7
ADMIN_PATHS = ("/admin", "/admin/", "/dashboard", "/manage", "/admin.html")
SETTLE_MS = 1500

_ADMIN_CUE = re.compile(r"관리자|관리 페이지|관리 화면|운영자|대시보드|\badmin\b|\bdashboard\b", re.IGNORECASE)
_NOT_FOUND = re.compile(r"\b404\b|not found|찾을 수 없|존재하지 않는 페이지|페이지가 없", re.IGNORECASE)


@dataclass(frozen=True)
class Rendered:
    url: str
    status: int
    title: str
    text: str
    has_password: bool


Render = Callable[[list[str]], list[Rendered]]


_RENDER_JS = """() => ({title: document.title,
    text: (document.body && document.body.innerText || '').trim(),
    pw: !!document.querySelector('input[type=password]')})"""


def snapshot_on(tab, url: str, status: int) -> Rendered:
    """지금 열려 있는 화면을 Rendered로 (합친 브라우저 점검이 첫 화면에 씀)."""
    info = tab.evaluate(_RENDER_JS)
    return Rendered(url, status, info["title"], info["text"], info["pw"])


def _status_only(url: str, request=None) -> Rendered:
    """브라우저가 화면으로 열지 못한 주소(예: Content-Type 없는 404를 파일 다운로드로 받음)는 일반 요청으로 상태만 확인한다.
    화면이 그려지지 않으므로 관리 화면일 수 없다 → 글자 없이 상태만 남긴다. 이것도 실패하면 0(확인 불가)."""
    from scanner.http import default_request

    try:
        resp = (request or default_request)(url)
        return Rendered(url, resp.status, "", "", False)
    except Exception:
        return Rendered(url, 0, "", "", False)


def render_on(tab, urls: list[str], request=None) -> list[Rendered]:
    out = []
    for u in urls:
        try:
            resp = tab.goto(u, wait_until="load", timeout=NAV_TIMEOUT_MS)
            tab.wait_for_timeout(SETTLE_MS)
            out.append(snapshot_on(tab, u, resp.status if resp else 0))
        except Exception:
            # 2026-11-26 맞후임: 없는 경로에 Content-Type 없이 404 → 브라우저가 "Download is starting"으로 실패 → 7번 확인 불가(치명 25점 손실)
            out.append(_status_only(u, request))
    return out


def render_pages(urls: list[str]) -> list[Rendered]:
    with mobile_context() as ctx:
        return render_on(ctx.new_page(), urls)


def admin_urls(url: str) -> list[str]:
    p = urlsplit(url)
    return [f"{p.scheme}://{p.netloc}{path}" for path in ADMIN_PATHS]


def looks_like_admin(page: Rendered, home: Rendered) -> bool:
    if page.status != 200 or page.text == home.text or page.has_password:
        return False
    head = page.title + "\n" + page.text[:2000]
    if _NOT_FOUND.search(head):
        return False
    return bool(_ADMIN_CUE.search(head))


def check(url: str, render: Optional[Render] = None, session=None, **_: object) -> CheckResult:
    targets = [url] + admin_urls(url)
    if session is not None:
        render = lambda _urls: session.get("admin")  # noqa: E731  (첫 화면 + 관리 경로, 같은 순서)
    try:
        pages = (render or render_pages)(targets)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"브라우저로 열기 실패 ({type(e).__name__})"])
    home, rest = pages[0], pages[1:]
    if home.status != 200:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면이 열리지 않음 (HTTP {home.status or '응답 없음'})"])
    found = [f"{urlsplit(r.url).path}: 로그인 없이 관리 화면이 열림 (제목 {r.title!r})" for r in rest if looks_like_admin(r, home)]
    if found:
        return CheckResult(ITEM_ID, Status.FAIL, found)
    failed = [r.url for r in rest if r.status == 0]
    if failed:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"열지 못한 관리 경로: {', '.join(failed)}"])
    return CheckResult(ITEM_ID, Status.PASS, [f"관리 경로 {len(rest)}개에서 로그인 없는 관리 화면을 찾지 못함"])

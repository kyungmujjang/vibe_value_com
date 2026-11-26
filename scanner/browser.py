"""브라우저 점검(7·23·27·28번 등)이 같이 쓰는 실행 설정.

- 휴대폰(iPhone 13) 크기로 연다. 23번 기준 폭 390과 맞춘다.
- `networkidle`은 실시간 연결을 여는 앱(9호 Firestore)에서 끝나지 않으므로 `load` 후 정해진 시간만 기다린다.
- 사이트 주인의 화면을 그대로 보려는 점검이라 다른 사이트 자원(글꼴·CDN)도 일반 방문처럼 받는다
  (키 수집용 `scanner.collect`는 다른 사이트 요청을 막는다 — 목적이 다르다).
"""
from __future__ import annotations

from contextlib import contextmanager
from typing import Iterator

from scanner.collect import USER_AGENT
from scanner.netguard import browser_allows

NAV_TIMEOUT_MS = 30000


@contextmanager
def mobile_context(bypass_csp: bool = False) -> Iterator[object]:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            device = dict(p.devices["iPhone 13"])
            device["user_agent"] = device.get("user_agent") or USER_AGENT
            ctx = browser.new_context(**device, bypass_csp=bypass_csp)
            # 페이지 안 자원이 내부망을 가리키면 막는다 (SSRF 방지, scanner.netguard)
            ctx.route("**/*", lambda route: route.continue_() if browser_allows(route.request.url) else route.abort())
            yield ctx
        finally:
            browser.close()


@contextmanager
def open_page(url: str, settle_ms: int, bypass_csp: bool = False) -> Iterator[tuple[object, object, int]]:
    """휴대폰 크기로 열고 `load` 뒤 settle_ms 기다린다. (ctx, tab, 첫 화면 HTTP 상태)를 넘긴다 (응답 없음 = 0)."""
    with mobile_context(bypass_csp=bypass_csp) as ctx:
        tab = ctx.new_page()
        resp = tab.goto(url, wait_until="load", timeout=NAV_TIMEOUT_MS)
        tab.wait_for_timeout(settle_ms)
        yield ctx, tab, (resp.status if resp else 0)

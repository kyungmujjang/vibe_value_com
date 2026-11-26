"""브라우저 점검 합치기: 주소 하나에 브라우저를 **한 번만** 띄워 7·18·23·25·26·27·28번 자료를 모은다.

전에는 항목마다 브라우저를 따로 띄워 앱 하나에 약 1분이 걸렸다(27번 30초 + 나머지 6번 × 4~10초).
순서 (같은 탭):
1. 첫 화면을 연다 (`load`). 이때부터 모든 요청을 시각과 함께 기록한다 (27번).
2. 3초 기다린 뒤 화면 자료를 읽는다: 23번 폭 → 18번 입력칸 → 26번 화면 글자 → 7번 첫 화면 →
   25번 버튼 처리 함수 → 28번 버튼(axe를 주입하므로 마지막).
3. 첫 화면을 연 지 30초가 될 때까지 기다린다. 27번은 그 30초 안의 요청만 센다 (읽는 데 시간이 걸려도 창이 늘지 않음).
4. 같은 탭으로 관리 경로를 연다 (7번).

- 28번 때문에 CSP 우회 모드로 연다 (axe 주입). 화면 동작에는 영향이 없다 (정답지 10개로 확인).
- 한 자료를 읽다 실패하면 그 항목만 확인 불가가 되도록 예외를 담아 둔다 (`get`에서 다시 던짐).
- 키 수집용 브라우저(`scanner.collect`)는 다른 사이트 요청을 막는 다른 설정이라 합치지 않는다.
- 아무것도 누르거나 입력하지 않는다.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field

from scanner.browser import NAV_TIMEOUT_MS, mobile_context
from scanner.checks import (
    check_07_admin_no_auth as c07,
    check_18_privacy_consent as c18,
    check_23_mobile as c23,
    check_25_unfinished as c25,
    check_27_request_flood as c27,
    check_28_button_visibility as c28,
)

SETTLE_MS = 3000
SESSION_ITEMS = (7, 18, 23, 25, 26, 27, 28)


@dataclass
class BrowserSession:
    url: str
    status: int = 0
    parts: dict[str, object] = field(default_factory=dict)
    seconds: float = 0.0

    def get(self, name: str):
        value = self.parts.get(name)
        if value is None:
            raise RuntimeError(f"브라우저 자료 없음: {name}")
        if isinstance(value, Exception):
            raise value
        return value


def _try(session: BrowserSession, name: str, fn) -> None:
    try:
        session.parts[name] = fn()
    except Exception as e:  # 그 항목만 확인 불가
        session.parts[name] = e


def run_session(url: str, observe_ms: int = c27.OBSERVE_MS, settle_ms: int = SETTLE_MS) -> BrowserSession:
    s = BrowserSession(url)
    started = time.monotonic()
    timed: list[tuple[float, str]] = []
    with mobile_context(bypass_csp=True) as ctx:
        tab = ctx.new_page()
        tab.on("request", lambda r: timed.append((time.monotonic(), r.url)) if r.url.startswith("http") else None)
        try:
            resp = tab.goto(url, wait_until="load", timeout=NAV_TIMEOUT_MS)
        except Exception as e:
            for name in ("mobile", "forms", "text", "unfinished", "buttons", "requests", "admin"):
                s.parts[name] = e
            return s
        nav_at = started
        s.status = resp.status if resp else 0
        tab.wait_for_timeout(settle_ms)

        _try(s, "mobile", lambda: c23.measure_mobile_on(ctx, tab, s.status))
        _try(s, "forms", lambda: c18.scan_forms_on(ctx, tab, s.status))
        _try(s, "text", lambda: _text(tab, s.status))
        _try(s, "home", lambda: c07.snapshot_on(tab, url, s.status))
        _try(s, "unfinished", lambda: c25.scan_page_on(ctx, tab, s.status))
        _try(s, "buttons", lambda: c28.scan_buttons_on(ctx, tab, s.status))

        left = observe_ms / 1000 - (time.monotonic() - nav_at)
        if left > 0:
            tab.wait_for_timeout(int(left * 1000))
        window_end = nav_at + observe_ms / 1000
        s.parts["requests"] = c27.Observation(s.status, [u for t, u in timed if t <= window_end])

        home = s.parts.get("home")
        if isinstance(home, Exception):
            s.parts["admin"] = home
        else:
            _try(s, "admin", lambda: [home] + c07.render_on(tab, c07.admin_urls(url)))
    s.seconds = round(time.monotonic() - started, 1)
    return s


def _text(tab, status: int) -> str:
    if status == 0 or status >= 400:
        raise RuntimeError(f"HTTP {status or '응답 없음'}")
    return tab.evaluate("() => (document.body && document.body.innerText) || ''")

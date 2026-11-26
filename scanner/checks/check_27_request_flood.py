"""점검 항목 27: 반복·폭주 요청.

실패 조건 (CLAUDE.md): 실제 브라우저로 30초 열어 두는 동안 **같은 주소 요청 10회 이상**.
- 다른 사이트 요청도 센다 (AI·DB API를 반복 호출하는 것이 비용 폭탄의 원인).
- 주소는 쿼리까지 포함한 전체 주소로 센다. Firestore 실시간 연결은 쿼리가 매번 달라 걸리지 않는다(9호).
  쿼리를 빼고 세면 실시간 연결을 폭주로 오탐한다.
- 화면을 열어 두기만 하고 아무것도 누르지 않는다.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from typing import Callable, Optional
from urllib.parse import urlsplit

from scanner.browser import NAV_TIMEOUT_MS, mobile_context
from scanner.result import CheckResult, Status

ITEM_ID = 27
OBSERVE_MS = 30000
LIMIT = 10


@dataclass(frozen=True)
class Observation:
    status: int
    requests: list[str]


def observe(url: str, observe_ms: int = OBSERVE_MS) -> Observation:
    reqs: list[str] = []
    with mobile_context() as ctx:
        tab = ctx.new_page()
        tab.on("request", lambda r: reqs.append(r.url) if r.url.startswith("http") else None)
        resp = tab.goto(url, wait_until="load", timeout=NAV_TIMEOUT_MS)
        tab.wait_for_timeout(observe_ms)
        return Observation(resp.status if resp else 0, list(reqs))


def judge(obs: Observation) -> CheckResult:
    if obs.status == 0 or obs.status >= 400:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면이 열리지 않음 (HTTP {obs.status or '응답 없음'})"])
    counts = Counter(obs.requests)
    flood = [(u, n) for u, n in counts.most_common() if n >= LIMIT]
    if flood:
        ev = []
        for u, n in flood:
            p = urlsplit(u)
            shown = f"{p.netloc}{p.path}" + ("?…" if p.query else "")  # 쿼리에 키가 있을 수 있어 생략
            ev.append(f"30초 동안 같은 주소 {n}회 요청: {shown}")
        return CheckResult(ITEM_ID, Status.FAIL, ev)
    top = counts.most_common(1)
    most = top[0][1] if top else 0
    return CheckResult(ITEM_ID, Status.PASS, [f"30초 동안 요청 {len(obs.requests)}건, 같은 주소 최대 {most}회"])


def check(url: str, watch: Optional[Callable[[str], Observation]] = None, session=None, **_: object) -> CheckResult:
    if session is not None:
        watch = lambda _u: session.get("requests")  # noqa: E731
    try:
        obs = (watch or observe)(url)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"브라우저로 열기 실패 ({type(e).__name__})"])
    return judge(obs)

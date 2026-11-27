"""점검 항목 23: 모바일 대응.

실패 조건 (CLAUDE.md): viewport 태그 없음, 또는 휴대폰 폭(390)에서 문서 폭 > 기기 폭.
- 문서 폭은 `document.documentElement.scrollWidth`, 비교 대상은 **기기 화면 폭 390** (`innerWidth`가 아님).
  내용이 넘치면 모바일 브라우저가 축소 표시하면서 innerWidth도 같이 커진다 (4호: 1116 = 1116).
- 속도 측정은 하지 않는다 (잴 때마다 값이 달라 재현성 원칙과 충돌, 2026-11-25).
- 실제 브라우저(iPhone 13 크기)로 열고 `load` 뒤 잠깐 기다린다. `networkidle`은 실시간 연결을 여는 앱(9호 Firestore)에서 끝나지 않는다.
  화면 모양이 정상이어야 폭을 잴 수 있으므로 다른 사이트 자원(글꼴·CSS CDN)도 일반 방문처럼 받는다. 사이트에 보내는 요청은 첫 화면 열기뿐이다.
- 브라우저를 못 띄우거나 첫 화면이 열리지 않으면 확인 불가.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable, Optional

from scanner.browser import open_page
from scanner.result import CheckResult, Status

ITEM_ID = 23
DEVICE_WIDTH = 390
SETTLE_MS = 2000


@dataclass(frozen=True)
class MobileMeasure:
    status: int  # 첫 화면 HTTP 상태
    viewport: Optional[str]  # <meta name="viewport"> content, 없으면 None
    doc_width: int
    device_width: int = DEVICE_WIDTH


def measure_mobile_on(ctx, tab, status: int) -> MobileMeasure:
    """이미 열린 화면에서 읽는다 (합친 브라우저 점검 `scanner.browser_session`이 씀)."""
    info = tab.evaluate(
        """() => {
          const m = document.querySelector('meta[name="viewport" i]');
          return {viewport: m ? (m.getAttribute('content') || '') : null,
                  doc: document.documentElement.scrollWidth, screen: screen.width};
        }"""
    )
    return MobileMeasure(status, info["viewport"], int(info["doc"]), int(info["screen"]))


def measure_mobile(url: str) -> MobileMeasure:
    with open_page(url, SETTLE_MS) as (ctx, tab, status):
        return measure_mobile_on(ctx, tab, status)


def judge(m: MobileMeasure) -> CheckResult:
    if m.status == 0 or m.status >= 400:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면이 열리지 않음 (HTTP {m.status or '응답 없음'})"])
    problems = []
    if m.viewport is None:
        problems.append('viewport 태그 없음 (<meta name="viewport" content="width=device-width, initial-scale=1">)')
    if m.doc_width > m.device_width:
        problems.append(f"휴대폰 폭 {m.device_width}에서 문서 폭 {m.doc_width} → 가로로 넘침")
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems)
    return CheckResult(ITEM_ID, Status.PASS, [f"viewport 있음, 휴대폰 폭 {m.device_width}에서 문서 폭 {m.doc_width}"])


def check(url: str, measure: Optional[Callable[[str], MobileMeasure]] = None, session=None, **_: object) -> CheckResult:
    if session is not None:
        measure = lambda _u: session.get("mobile")  # noqa: E731
    try:
        m = (measure or measure_mobile)(url)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"브라우저로 열기 실패 ({type(e).__name__})"])
    return judge(m)


_VIEWPORT = re.compile(r"<meta[^>]+name\s*=\s*[\"']?viewport", re.IGNORECASE)


def check_html(html: str, where: str = "") -> CheckResult:
    """브라우저 없이 HTML 글자만: viewport 태그가 있는가 (무료 빠른 점검·코드 입력의 HTML 파일, 2026-11-27).
    휴대폰 폭 넘침은 배포 주소의 정밀 점검에서만 잰다 → 여기서 통과해도 정밀 점검에서 실패할 수 있다(반대는 없음)."""
    at = f" ({where})" if where else ""
    if _VIEWPORT.search(html):
        return CheckResult(ITEM_ID, Status.PASS, [f"viewport 태그 있음{at} — 휴대폰 폭 넘침은 배포 주소 정밀 점검에서"])
    return CheckResult(ITEM_ID, Status.FAIL, [f"viewport 태그 없음{at} — 휴대폰에서 화면이 작게 보임"])

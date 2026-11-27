"""점검 항목 28: 버튼 가시성.

실패 조건 (CLAUDE.md): 아래 중 하나라도 있으면 실패.
1. 클릭되는데 버튼·링크가 아닌 요소 (키보드로 못 누름). 클릭 처리 함수는 개발자 도구 기능(CDP)과 React 속성으로 찾는다.
   - 안에 키보드로 조작되는 요소(button·a[href]·summary·input 등)가 있으면 제외: 클릭을 안쪽으로 넘기는 카드(8호 함정),
     React가 최상위 상자(#root)에 붙이는 공용 처리 함수.
2. 링크가 아닌 밑줄 글자. `button`·`summary`·`[role=button]` 안의 밑줄은 제외(밑줄 모양 진짜 버튼, 8호 함정). `ins`·`abbr` 제외.
3. 버튼 글자 대비 4.5:1 미만 (axe `color-contrast`).
4. 버튼 24×24px 미만 — **axe가 아니라 크기를 직접 잰다** (axe target-size는 주변 간격 예외로 8호 16×16을 놓침).
5. 이름 없는 아이콘 버튼 (axe `button-name`, `link-name`).
- axe 결과는 **버튼·링크로만 거른다** (일반 회색 글자 대비는 이 항목이 아님, 2호·5호).
- CSP가 강한 사이트는 axe 주입이 막히므로 점검 브라우저를 CSP 우회 모드로 연다. 아무것도 누르지 않는다.
- 첫 화면만 본다.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from importlib import resources
from typing import Callable, Optional

from scanner.browser import open_page
from scanner.result import CheckResult, Status

ITEM_ID = 28
SETTLE_MS = 3000
MIN_SIZE = 24
MAX_ELEMENTS = 3000
AXE_RULES = ["color-contrast", "button-name", "link-name"]

BUTTONISH = "button, a[href], [role=button], [role=link], input[type=button], input[type=submit], input[type=reset]"
KEYBOARD = ("button, a[href], summary, input, select, textarea, [role=button], [role=link], "
            "[tabindex]:not([tabindex='-1'])")
INTERACTIVE_TAGS = ("button", "a", "input", "select", "textarea", "label", "summary", "option", "details")


@dataclass
class ButtonScan:
    status: int
    fake_buttons: list[str] = field(default_factory=list)
    underlined: list[str] = field(default_factory=list)
    low_contrast: list[str] = field(default_factory=list)
    too_small: list[str] = field(default_factory=list)
    no_name: list[str] = field(default_factory=list)


def _axe_source() -> str:
    return resources.files("axe_playwright_python").joinpath("axe.min.js").read_text(encoding="utf-8")


_PAGE_JS = """([BUTTONISH, MIN]) => {
  const visible = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const label = e => ((e.innerText || e.value || e.getAttribute('aria-label') || e.tagName) + '').trim().slice(0, 30);
  const underlined = Array.from(document.body.querySelectorAll('*')).filter(e =>
    e.childElementCount === 0 && (e.innerText || '').trim() && visible(e) &&
    !e.closest('a, button, summary, [role=button], [role=link], ins, abbr') &&
    getComputedStyle(e).textDecorationLine.includes('underline')).map(label);
  const small = Array.from(document.querySelectorAll('button, [role=button], input[type=button], input[type=submit], input[type=reset]'))
    .filter(visible).filter(e => { const r = e.getBoundingClientRect(); return r.width < MIN || r.height < MIN; })
    .map(e => { const r = e.getBoundingClientRect(); return `${label(e)} (${Math.round(r.width)}×${Math.round(r.height)}px)`; });
  return {underlined, small};
}"""

_AXE_JS = """async ([rules, BUTTONISH]) => {
  const r = await axe.run(document, {runOnly: {type: 'rule', values: rules}});
  const out = [];
  for (const v of r.violations) for (const n of v.nodes) {
    const el = document.querySelector(n.target[0]);
    const btn = el && el.closest(BUTTONISH);
    if (!btn) continue;  // 버튼·링크가 아닌 글자는 28번 대상 아님
    out.push({rule: v.id, text: ((btn.innerText || btn.value || btn.outerHTML) + '').trim().slice(0, 30),
              why: (n.any[0] && n.any[0].data && n.any[0].data.contrastRatio) || ''});
  }
  return out;
}"""

_ELEMENT_JS = """function(KEYBOARD, TAGS) {
  const k = Object.keys(this).find(k => k.startsWith('__reactProps'));
  const react = !!(k && this[k] && this[k].onClick);
  const tag = this.tagName.toLowerCase();
  const role = this.getAttribute('role');
  const interactive = TAGS.includes(tag) || role === 'button' || role === 'link';
  const inner = !!this.querySelector(KEYBOARD);
  const r = this.getBoundingClientRect();
  return {tag, react, interactive, inner, visible: r.width > 0 && r.height > 0,
          text: (this.innerText || '').trim().slice(0, 30)};
}"""


def scan_buttons_on(ctx, tab, status: int) -> ButtonScan:
    """이미 열린 화면에서 읽는다 (합친 브라우저 점검 `scanner.browser_session`이 씀). CSP 우회 모드로 연 화면이어야 axe가 들어간다."""
    out = ButtonScan(status)
    if out.status == 0 or out.status >= 400:
        return out
    basic = tab.evaluate(_PAGE_JS, [BUTTONISH, MIN_SIZE])
    out.underlined, out.too_small = basic["underlined"], basic["small"]
    tab.add_script_tag(content=_axe_source())
    for v in tab.evaluate(_AXE_JS, [AXE_RULES, BUTTONISH]):
        if v["rule"] == "color-contrast":
            out.low_contrast.append(f"{v['text']} (대비 {v['why']})" if v["why"] else v["text"])
        else:
            out.no_name.append(v["text"])
    out.fake_buttons = _fake_buttons(ctx, tab)
    return out


def scan_buttons(url: str) -> ButtonScan:
    with open_page(url, SETTLE_MS, bypass_csp=True) as (ctx, tab, status):
        return scan_buttons_on(ctx, tab, status)


def _fake_buttons(ctx, tab) -> list[str]:
    cdp = ctx.new_cdp_session(tab)
    res = cdp.send("Runtime.evaluate", {"expression": "Array.from(document.body.querySelectorAll('*'))"})
    props = cdp.send("Runtime.getProperties", {"objectId": res["result"]["objectId"], "ownProperties": True})
    found = []
    elems = [p for p in props["result"] if p["name"].isdigit()][:MAX_ELEMENTS]
    for p in elems:
        oid = p["value"]["objectId"]
        listeners = cdp.send("DOMDebugger.getEventListeners", {"objectId": oid, "depth": 0})["listeners"]
        # click만 "누르는 요소"로 본다. pointerdown·mousedown만 있으면 넘기는 카드·드래그일 수 있음 (2026-11-27 eoltype 넘기는 카드 오탐)
        has_click = any(l["type"] == "click" for l in listeners)
        info = cdp.send("Runtime.callFunctionOn", {
            "objectId": oid, "functionDeclaration": _ELEMENT_JS, "returnByValue": True,
            "arguments": [{"value": KEYBOARD}, {"value": list(INTERACTIVE_TAGS)}],
        })["result"]["value"]
        if (has_click or info["react"]) and not info["interactive"] and not info["inner"] and info["visible"]:
            found.append(f"<{info['tag']}> {info['text']!r}")
    return found


def judge(s: ButtonScan) -> CheckResult:
    if s.status == 0 or s.status >= 400:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면이 열리지 않음 (HTTP {s.status or '응답 없음'})"])
    groups = [
        ("클릭되는데 버튼·링크가 아님(키보드로 못 누름)", s.fake_buttons),
        ("링크가 아닌 밑줄 글자", s.underlined),
        ("버튼 글자 대비 4.5:1 미만", s.low_contrast),
        (f"버튼이 {MIN_SIZE}×{MIN_SIZE}px보다 작음", s.too_small),
        ("이름 없는 버튼·링크(아이콘만)", s.no_name),
    ]
    ev = [f"{name}: {', '.join(dict.fromkeys(items))}" for name, items in groups if items]
    if ev:
        return CheckResult(ITEM_ID, Status.FAIL, ev)
    return CheckResult(ITEM_ID, Status.PASS, ["버튼 문제 5종을 찾지 못함 (첫 화면)"])


def check(url: str, scan: Optional[Callable[[str], ButtonScan]] = None, session=None, **_: object) -> CheckResult:
    if session is not None:
        scan = lambda _u: session.get("buttons")  # noqa: E731
    try:
        s = (scan or scan_buttons)(url)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"브라우저 점검 실패 ({type(e).__name__}: {str(e)[:80]})"])
    return judge(s)

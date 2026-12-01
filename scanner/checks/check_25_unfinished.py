"""점검 항목 25: 미완성 흔적.

실패 조건 (CLAUDE.md): 화면 글자에 Lorem ipsum·Coming soon·TODO(단어 단독)·준비 중·(데모), 또는 버튼 처리 함수가 없거나 비어 있음(`() => {}`).
"To-Do 목록"처럼 기능 이름은 제외.

두 갈래로 본다 (실험: `experiments/2026-11-25_item25_buttons/`).
1. **화면에 실제로 보이는 글자** (`innerText`). JS 코드 속 글자는 보지 않는다(`.catch(()=>{})` 등 오탐 방지, 맞후임).
   - TODO는 대문자 단독만. "To-Do", "TODO 리스트/목록/앱" 같은 기능 이름은 제외.
   - "곧 시작하는"(6호 함정), "준비물"(10호 함정)은 걸리지 않는다.
2. **버튼을 누르지 않고** 붙어 있는 처리 함수 코드를 꺼내 본다 (Chrome 개발자 도구 기능).
   - 버튼의 click 계열 처리 + (제출 버튼이면) 폼의 submit 처리 + React의 onClick/onSubmit 속성.
   - React가 관리하는 버튼은 React가 붙이는 빈 자리표시 함수를 무시한다.
   - 처리가 하나도 없거나 모두 비어 있으면 실패. `alert(...)` 하나뿐이고 "준비·곧·coming"이 들어 있으면 실패.
   - 버튼 누르기 방식은 쓰지 않는다 (미탐·오탐이 많고, 남의 앱 버튼을 누르면 삭제·결제·발송 위험).
   - 처리 있음으로 보는 것: 링크 안 버튼, action 있는 폼, reset 버튼, `method=dialog` 폼, popovertarget/commandfor,
     비활성(disabled) 버튼, 조상 요소(document 등)에 click 처리가 걸린 버튼(jQuery·앱 코드 위임일 수 있음 → 오탐 방지,
     2026-12-01부터 React 버튼도 — 단 React 앱 뿌리 요소의 처리는 React 자신의 것이라 뺌).
- 한계: Vue·Svelte는 실제 처리 함수를 감싼 함수가 붙어 빈 처리를 못 볼 수 있다(미탐). 첫 화면만 본다.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Callable, Optional

from scanner.browser import open_page
from scanner.result import CheckResult, Status

ITEM_ID = 25
SETTLE_MS = 3000
MAX_BUTTONS = 200

TEXT_PATTERNS: dict[str, re.Pattern[str]] = {
    "Lorem ipsum": re.compile(r"lorem ipsum", re.IGNORECASE),
    "Coming soon": re.compile(r"coming\s+soon", re.IGNORECASE),
    "TODO": re.compile(r"(?<![A-Za-z-])TODO(?![A-Za-z-])(?!\s*(?:리스트|목록|앱|list|app))"),
    "준비 중": re.compile(r"준비\s?중(?!요)"),
    "(데모)": re.compile(r"[(\[]\s*(?:데모|demo)\s*[)\]]", re.IGNORECASE),
}

EMPTY_FN = re.compile(
    r"^\s*(?:async\s*)?(?:function\s*[\w$]*\s*\([^)]*\)|\([^)]*\)|[\w$]+)\s*(?:=>)?\s*"
    r"(?:\{\s*(?:return\s*;?)?\s*\}|void 0|null|undefined)\s*$"
)
_ALERT_ONLY = re.compile(
    r"^\s*(?:async\s*)?(?:function\s*[\w$]*\s*)?(?:\([^)]*\)|[\w$]+)\s*(?:=>)?\s*\{?\s*(?:window\.)?alert\(([^;{}]*)\)\s*;?\s*\}?\s*$"
)
_SOON = re.compile(r"준비|곧|coming|soon|예정", re.IGNORECASE)
CLICKISH = ("click", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend")


def find_text_marks(text: str) -> list[str]:
    out = []
    for name, pat in TEXT_PATTERNS.items():
        m = pat.search(text)
        if m:
            line_start = text.rfind("\n", 0, m.start()) + 1
            line_end = text.find("\n", m.end())
            line = text[line_start: line_end if line_end >= 0 else None].strip()
            out.append(f"{name}: {line[:40]!r}")
    return out


def cut_function(text: str) -> str:
    """압축된 한 줄에서 함수 하나만 잘라 낸다 (중괄호 짝 맞춤, 문자열 안 괄호는 건너뜀)."""
    arrow = text.find("=>")
    if arrow >= 0 and not text[arrow + 2:].lstrip().startswith("{"):
        d = 0
        for k in range(arrow + 2, len(text)):
            c = text[k]
            if c in "([{":
                d += 1
            elif c in ")]}":
                if d == 0:
                    return text[:k]
                d -= 1
            elif c in ",;" and d == 0:
                return text[:k]
        return text
    start = text.find("{", arrow if arrow >= 0 else 0)
    if start < 0:
        return text
    d, q, k = 0, None, start
    while k < len(text):
        c = text[k]
        if q:
            if c == "\\":
                k += 1
            elif c == q:
                q = None
        elif c in "\"'`":
            q = c
        elif c == "{":
            d += 1
        elif c == "}":
            d -= 1
            if d == 0:
                return text[: k + 1]
        k += 1
    return text


def judge_handlers(handlers: list[str]) -> Optional[str]:
    """버튼 하나의 처리 함수 목록 → 문제 설명 (문제 없으면 None)."""
    # 사실만 쓴다 (2026-11-27): 장식용 버튼일 수 있어 "미완성"이라 단정하지 않음 (ridm.ai 채팅 미리보기 속 버튼)
    if not handlers:
        return "눌러도 아무 일이 없음 (처리 함수 없음)"
    if all(EMPTY_FN.match(h) for h in handlers):
        return "눌러도 아무 일이 없음 (처리 함수가 비어 있음)"
    real = [h for h in handlers if not EMPTY_FN.match(h)]
    if len(real) == 1:
        m = _ALERT_ONLY.match(real[0].strip())
        if m and _SOON.search(m.group(1)):
            return "'준비 중' 알림만 띄움"
    return None


@dataclass
class ButtonInfo:
    label: str
    handlers: list[str]
    native: bool = False  # 링크·폼 action·reset 등 브라우저 기본 동작이 있음
    delegated: bool = False  # 조상 요소에 click 처리 (위임일 수 있음)


@dataclass
class PageScan:
    status: int
    text: str = ""
    buttons: list[ButtonInfo] = field(default_factory=list)


_BUTTON_INFO_JS = """function() {
  const k = Object.keys(this).find(k => k.startsWith('__reactProps'));
  const rp = k ? this[k] : null;
  const form = this.form;
  const isSubmit = !!form && (this.type === 'submit');
  let reactOnSubmit = null;
  if (isSubmit) { const fk = Object.keys(form).find(k => k.startsWith('__reactProps'));
    if (fk && form[fk] && form[fk].onSubmit) reactOnSubmit = String(form[fk].onSubmit); }
  const r = this.getBoundingClientRect();
  const native = !!this.closest('a[href]') || (isSubmit && !!form.getAttribute('action')) || this.type === 'reset'
    || (form && (form.getAttribute('method') || '').toLowerCase() === 'dialog')
    || this.hasAttribute('popovertarget') || this.hasAttribute('commandfor') || this.disabled;
  return {label: (this.innerText || this.value || this.getAttribute('aria-label') || '').trim().slice(0, 30),
          reactManaged: !!rp, reactOnClick: rp && rp.onClick ? String(rp.onClick) : null,
          reactOnSubmit, isSubmit, native, visible: r.width > 0 && r.height > 0};
}"""


def scan_page_on(ctx, tab, status: int) -> PageScan:
    """이미 열린 화면에서 읽는다 (합친 브라우저 점검 `scanner.browser_session`이 씀)."""
    out = PageScan(status)
    if out.status == 0 or out.status >= 400:
        return out
    out.text = tab.evaluate("() => (document.body && document.body.innerText) || ''")
    cdp = ctx.new_cdp_session(tab)
    # HTML 안 <script>는 위치(줄·칸)가 HTML 기준으로 오므로 스크립트 시작 위치를 빼야 한다.
    starts: dict[str, tuple[int, int]] = {}
    cdp.on("Debugger.scriptParsed", lambda e: starts.__setitem__(e["scriptId"], (e["startLine"], e["startColumn"])))
    cdp.send("Runtime.enable")
    cdp.send("Debugger.enable")
    sources: dict[str, list[str]] = {}

    def code_of(listener) -> str:
        h = listener.get("handler")
        if h and h.get("objectId"):
            r = cdp.send("Runtime.callFunctionOn", {"objectId": h["objectId"], "returnByValue": True,
                                                    "functionDeclaration": "function(){return String(this)}"})
            return r["result"].get("value", "?")
        sid = listener.get("scriptId")
        if sid:
            if sid not in sources:
                sources[sid] = cdp.send("Debugger.getScriptSource", {"scriptId": sid})["scriptSource"].split("\n")
            lines = sources[sid]
            sl, sc = starts.get(sid, (0, 0))
            ln = listener["lineNumber"] - sl
            col = listener["columnNumber"] - (sc if ln == 0 else 0)
            line = lines[ln] if 0 <= ln < len(lines) else ""
            return cut_function(line[max(col, 0): max(col, 0) + 2000])
        return "?"

    def listeners(object_id: str, types: tuple[str, ...], depth: int = 0) -> list[dict]:
        ls = cdp.send("DOMDebugger.getEventListeners",
                      {"objectId": object_id, "depth": depth, "objectGroup": "item25"})["listeners"]
        return [l for l in ls if l["type"] in types]

    res = cdp.send("Runtime.evaluate", {"expression":
        "Array.from(document.querySelectorAll('button, input[type=submit], input[type=button], [role=button]'))"})
    props = cdp.send("Runtime.getProperties", {"objectId": res["result"]["objectId"], "ownProperties": True})
    for p in [p for p in props["result"] if p["name"].isdigit()][:MAX_BUTTONS]:
        oid = p["value"]["objectId"]
        info = cdp.send("Runtime.callFunctionOn", {"objectId": oid, "returnByValue": True,
                                                   "functionDeclaration": _BUTTON_INFO_JS})["result"]["value"]
        if not info["visible"]:
            continue
        handlers: list[str] = []
        if not info["reactManaged"]:
            handlers += [code_of(l) for l in listeners(oid, CLICKISH)]
        if info["isSubmit"]:
            form = cdp.send("Runtime.callFunctionOn", {"objectId": oid,
                                                       "functionDeclaration": "function(){return this.form}"})["result"]
            handlers += [code_of(l) for l in listeners(form["objectId"], ("submit",))]
        handlers += [h for h in (info["reactOnClick"], info["reactOnSubmit"]) if h]
        delegated = False
        if not handlers:
            # React 버튼도 위임을 봄 (2026-12-01 실제 사이트 plainfeed 오탐: React 앱인데 클릭은 document에 건 앱 코드가 받음).
            # React가 스스로 거는 앱 뿌리 요소(__reactContainer$·_reactRootContainer)의 처리는 빼야 빈 React 버튼을 계속 잡음.
            anc = cdp.send("Runtime.callFunctionOn", {"objectId": oid, "functionDeclaration":
                "function(){const root=e=>e._reactRootContainer||Object.keys(e).some(k=>k.startsWith('__reactContainer$'));"
                "const a=[];let e=this.parentElement;while(e){if(!root(e))a.push(e);e=e.parentElement}a.push(document);a.push(window);return a}"})["result"]
            aprops = cdp.send("Runtime.getProperties", {"objectId": anc["objectId"], "ownProperties": True})
            delegated = any(listeners(ap["value"]["objectId"], CLICKISH)
                            for ap in aprops["result"] if ap["name"].isdigit())
        out.buttons.append(ButtonInfo(info["label"], handlers, info["native"], delegated))
    return out


def scan_page(url: str) -> PageScan:
    with open_page(url, SETTLE_MS) as (ctx, tab, status):
        return scan_page_on(ctx, tab, status)


def judge(s: PageScan) -> CheckResult:
    if s.status == 0 or s.status >= 400:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면이 열리지 않음 (HTTP {s.status or '응답 없음'})"])
    problems = [f"화면 글자 — {m}" for m in find_text_marks(s.text)]
    for b in s.buttons:
        if b.native or b.delegated:
            continue
        why = judge_handlers(b.handlers)
        if why:
            problems.append(f"버튼 {b.label!r}: {why}" if b.label.strip() else f"글자 없는 버튼(아이콘): {why}")
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems)
    return CheckResult(ITEM_ID, Status.PASS, [f"미완성 글자 없음, 버튼 {len(s.buttons)}개 모두 처리 함수 있음 (첫 화면)"])


def check(url: str, scan: Optional[Callable[[str], PageScan]] = None, session=None, **_: object) -> CheckResult:
    if session is not None:
        scan = lambda _u: session.get("unfinished")  # noqa: E731
    try:
        s = (scan or scan_page)(url)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"브라우저 점검 실패 ({type(e).__name__}: {str(e)[:80]})"])
    return judge(s)

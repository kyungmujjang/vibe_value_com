"""점검 항목 30: 에러를 조용히 삼킴 (2026-11-27 추가, 무료 10가지 중 하나 — "에러가 나도 조용히 넘어가요").

실패 조건: **요청·파일·DB·AI 작업**을 감싼 오류 처리가 비어 있어, 그 작업이 실패해도 아무 표시 없이 넘어감.
- Python(.py, 노트북에서 바꾼 코드): `try:` 본문에 바깥 작업이 있고, 받는 쪽이 **넓은 예외**(`except:`·`except Exception`·`BaseException`)인데
  본문이 `pass`·`...`뿐. `except FileNotFoundError: pass`처럼 **예외를 콕 집은 것은 의도로 보고 제외**.
- JS·TS·앱스 스크립트(.gs)·HTML 안 스크립트: `try { 바깥 작업 } catch (e) {}`.
- 의도적 무시로 보고 제외: 바깥 작업이 없는 빈 처리(`try { localStorage… } catch {}`), **주석으로 이유를 적은 빈 처리**,
  빈 `.catch(() => {})` 전부 — 실측(2026-11-27): 정답지 9호(Firebase 라이브러리)·맞후임(글꼴 미리 받기·서비스 워커 캐시)에서
  잡힌 3곳이 모두 의도적 무시였음. promise 체인의 빈 .catch는 규칙으로 의도를 가릴 수 없어 뺀다(놓치는 것은 감수).
- 근거는 `파일:줄 — 무엇` (코드 값은 옮기지 않음). 코드 파일이 없으면 미점검.
한계: 오류를 `console.log`만 하고 넘기는 것, 바깥 작업을 다른 함수로 감싸 부르는 것은 못 봄.
"""
from __future__ import annotations

import re

from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 30
MAX_EVIDENCE = 5
PY_EXT = (".py", ".ipynb")
JS_EXT = (".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".html", ".gs")
LOOKBACK_LINES = 40  # Python: except 위로 try를 찾는 줄 수

# 실패하면 사용자가 알아야 하는 바깥 작업 (네트워크·파일·DB·AI·메일·시트)
_IO = re.compile(
    r"\brequests\.\w+\(|\bhttpx\.|\burlopen\(|\baiohttp\.|\bopen\(|\.write\(|\.read_text\(|\.write_text\(|\bjson\.dump|"
    r"\.execute\(|\.commit\(|\bsqlite3\.|\bpsycopg|\bpymysql|\bsmtplib\.|\bshutil\.|\bos\.(?:remove|rename|makedirs)\(|"
    r"\bsubprocess\.|\.chat\.completions\.|\.messages\.create\(|\bgenerate_content\(|\bopenai\b|\banthropic\b|"
    r"\bfetch\(|\baxios\b|\.from\(\s*['\"`]|\bsupabase\b|\b(?:getDocs?|setDoc|addDoc|updateDoc|deleteDoc)\(|"
    r"\bfs\.\w+|\bwriteFile|\breadFile|\bUrlFetchApp\.|\bGmailApp\.|\bMailApp\.|\bDriveApp\.|\bSpreadsheetApp\.|"
    r"\bXMLHttpRequest\b|\$\.(?:ajax|get|post)\(")

_PY_EXCEPT = re.compile(r"^(\s*)except\s*(?:(?:Exception|BaseException)(?:\s+as\s+\w+)?)?\s*:\s*(.*)$")
_PY_EMPTY = re.compile(r"^(?:pass|\.\.\.)\s*$")  # 주석이 붙으면(# 이유) 의도로 보고 제외
_JS_EMPTY_CATCH = re.compile(r"\bcatch\s*(?:\(\s*\w*\s*\))?\s*\{\s*\}")  # 주석이 든 catch는 의도로 보고 제외
TRY_WINDOW = 600  # JS: catch 앞 이 글자 수 안의 try 본문만 본다 (압축 코드에서 엉뚱한 곳까지 보지 않게)


def _python_hits(path: str, text: str) -> list[str]:
    lines = text.splitlines()
    hits = []
    for i, line in enumerate(lines):
        m = _PY_EXCEPT.match(line)
        if not m:
            continue
        indent, rest = len(m.group(1)), m.group(2).strip()
        if rest:  # 한 줄짜리 `except: pass`
            if not _PY_EMPTY.match(rest):
                continue
        else:  # 다음 줄들이 pass·...뿐인지 (주석 줄이 있으면 이유를 적은 것 → 제외)
            body = []
            for nxt in lines[i + 1:]:
                if not nxt.strip():
                    continue
                if nxt.strip().startswith("#"):
                    body.append(nxt.strip())
                    continue
                if len(nxt) - len(nxt.lstrip()) <= indent:
                    break
                body.append(nxt.strip())
            if not body or not all(_PY_EMPTY.match(b) for b in body):
                continue
        # 같은 들여쓰기의 try: 를 위로 찾아 그 본문에 바깥 작업이 있는지
        for j in range(i - 1, max(-1, i - LOOKBACK_LINES), -1):
            s = lines[j]
            if s.strip() and len(s) - len(s.lstrip()) == indent and s.strip().startswith("try"):
                if _IO.search("\n".join(lines[j:i])):
                    hits.append(f"{path}:{i + 1} — 넓은 except가 비어 있음 (요청·파일·DB 작업의 실패를 조용히 넘김)")
                break
            if s.strip() and len(s) - len(s.lstrip()) < indent:
                break
    return hits


def _line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


def _js_hits(path: str, text: str) -> list[str]:
    hits = []
    for m in _JS_EMPTY_CATCH.finditer(text):
        start = text.rfind("try", max(0, m.start() - TRY_WINDOW), m.start())
        if start == -1:
            continue
        if _IO.search(text[start:m.start()]):
            hits.append(f"{path}:{_line_of(text, m.start())} — 빈 catch (요청·파일·DB 작업의 실패를 조용히 넘김)")
    return hits


def check(code: CodeInput) -> CheckResult:
    srcs = [(p, t) for p, t in code.sources() if p.endswith(PY_EXT + JS_EXT)]
    if not srcs:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, ["코드 파일이 없음"])
    hits: list[str] = []
    for path, text in srcs:
        hits += _python_hits(path, text) if path.endswith(PY_EXT) else _js_hits(path, text)
    if hits:
        extra = [f"그 밖에 {len(hits) - MAX_EVIDENCE}곳"] if len(hits) > MAX_EVIDENCE else []
        return CheckResult(ITEM_ID, Status.FAIL, hits[:MAX_EVIDENCE] + extra)
    return CheckResult(ITEM_ID, Status.PASS, ["요청·파일·DB 작업의 에러를 조용히 넘기는 곳을 찾지 못함"])

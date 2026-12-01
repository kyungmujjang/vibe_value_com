"""5·9·11번의 의심 위치를 규칙으로 찾고 주변 코드 조각을 자른다 (LLM에 보낼 것은 이 조각뿐).

- 5번 AI 호출: OpenAI·Anthropic·Gemini SDK 호출, 그 API 주소로 보내는 fetch. 판정 거리: 입력 길이·응답 토큰·호출 횟수 제한.
- 9번 인젝션: SQL 실행(execute·query·raw), 명령 실행(exec·system·subprocess·child_process), eval.
  입력값을 문자열에 직접 끼워 넣는 꼴(f-string·`${}`·`+`·`%`)이 실행 함수 인자에 바로 보이면 **규칙이 확실한 실패**로 보고 LLM에 보내지 않는다.
- 11번 삭제·덮어쓰기: 파일 삭제·덮어쓰기, DB delete, localStorage clear, DELETE 요청, 그리고 목록 덮어쓰기(`save([])`·`splice`·`filter(…!==…)`)와
  삭제 이름이 붙은 클릭 처리. 판정 거리: 실행 전 확인 절차.
- 조각은 찾은 줄 위아래 `CONTEXT_LINES`줄, 겹치면 합친다. 항목당 `MAX_SNIPPETS`개, 조각당 `MAX_SNIPPET_CHARS`자.
- 보내기 전에 1~3번 키 패턴과 긴 토큰 모양 글자를 가린다.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from scanner.checks import check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys
from scanner.code_input import CodeInput

CONTEXT_LINES = 12
MAX_SNIPPETS = 6
MAX_SNIPPET_CHARS = 2500
CODE_EXT = (".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".py", ".vue", ".svelte", ".html", ".ipynb", ".gs")


@dataclass(frozen=True)
class Snippet:
    item_id: int
    path: str
    start: int  # 1부터 세는 줄 번호
    end: int
    text: str
    hit_line: int
    rule_fail: bool = False  # 규칙만으로 확실한 실패 (LLM에 보내지 않음)
    rule_note: str = ""
    hit_lines: tuple[int, ...] = ()  # 조각 안의 의심 줄 전부 (합친 조각은 여러 개). 비면 hit_line 하나

    @property
    def where(self) -> str:
        """리포트에 쓰는 위치. 줄 번호는 모델이 아니라 규칙이 찾은 줄로만 적는다 (모델이 쓴 줄 번호는 자주 틀림)."""
        return f"{self.path}:{', '.join(map(str, self.hit_lines or (self.hit_line,)))}"


LOCATORS: dict[int, list[re.Pattern[str]]] = {
    5: [
        re.compile(r"\b(?:chat\.completions|responses|messages|completions)\.(?:create|stream|parse)\s*\("),
        re.compile(r"\bChatCompletion\.create\s*\(|\bgenerateContent(?:Stream)?\s*\(|\bgenerate_content\s*\("),
        re.compile(r"api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com"),
    ],
    9: [
        re.compile(r"\.(?:execute|executemany|executescript|query|raw|unsafe|\$queryRawUnsafe|\$executeRawUnsafe)\s*\("),
        # exec는 맨 exec(…)·child_process.exec(…)만. `re.exec(…)`(정규식)는 명령 실행이 아님 (2026-11-27 맞후임 parse.js)
        re.compile(r"\b(?:os\.system|os\.popen|subprocess\.(?:run|call|Popen|check_output|check_call)|execSync|spawn|eval)\s*\("
                   r"|(?<![.\w])exec\s*\(|\b(?:child_process|cp)\.exec\s*\("),
        re.compile(r"\.(?:or|filter|textSearch)\s*\(\s*`[^`]*\$\{"),  # Supabase 필터 문자열에 입력 끼워 넣기
    ],
    11: [
        re.compile(r"\b(?:os\.remove|os\.unlink|os\.rmdir|shutil\.rmtree|shutil\.move|Path\([^)]*\)\.unlink|\.unlink\s*\(|rmtree)\b"),
        re.compile(r"\bfs\.(?:unlink|unlinkSync|rm|rmSync|rmdir|rmdirSync|writeFile|writeFileSync)\b"),
        re.compile(r"\bopen\([^)]*,\s*['\"]w[b+]?['\"]"),
        re.compile(r"\.delete\s*\(|localStorage\.(?:clear|removeItem)\s*\(|method\s*:\s*['\"`]DELETE['\"`]|\bDROP\s+TABLE\b|\bTRUNCATE\b"),
        # 바이브 코딩 앱은 삭제 API 대신 목록을 덮어써서 지운다 (정답지 3·6·10호)
        re.compile(r"\.splice\s*\(|\b\w+\(\s*\[\s*\]\s*\)|\.filter\(\s*\(?\w+\)?\s*=>[^)]*!==?"),
        # 삭제·초기화 이름이 붙은 클릭 처리 (예: getElementById("delete-all").addEventListener("click", …))
        re.compile(r"(?i)(?:delete|remove|clear|reset|삭제|지우|초기화)[^\n]{0,60}(?:addEventListener|onclick|onClick)"
                   r"|(?:addEventListener|onclick|onClick)[^\n]{0,60}(?:delete|remove|clear|삭제|지우|초기화)"),
    ],
}

# 구글 앱스 스크립트(.gs)에만 쓰는 위치 규칙 (2026-11-26). `.clear()` 같은 이름은 JS에서 흔해(map.clear, console.clear)
# 모든 파일에 쓰면 LLM 비용·무료 11번 오판이 생김 → .gs 파일에서만.
GS_LOCATORS: dict[int, list[re.Pattern[str]]] = {
    11: [re.compile(r"\.(?:clear|clearContents|clearContent|deleteRows?|deleteColumns?|deleteSheet|removeFile|removeFolder)\s*\("
                    r"|\.setTrashed\(\s*true\s*\)")],
}


def locators(item_id: int, path: str) -> list[re.Pattern[str]]:
    return LOCATORS[item_id] + (GS_LOCATORS.get(item_id, []) if path.endswith(".gs") else [])


# 9번: 실행 함수 인자에 입력을 직접 끼워 넣는 꼴이 같은 줄에 보이면 확실한 실패
_RULE_FAIL_9 = [
    (re.compile(r"\.(?:execute|executemany|query|raw)\s*\(\s*f[\"']"), "SQL 문에 f-string으로 값을 끼워 넣음"),
    (re.compile(r"\.(?:execute|executemany|query|raw)\s*\(\s*[\"'][^\"']*[\"']\s*(?:\+|%\s*[\w(])"), "SQL 문을 + 또는 %로 이어 붙임"),
    (re.compile(r"\.(?:execute|query|raw|\$queryRawUnsafe|\$executeRawUnsafe)\s*\(\s*`[^`]*\$\{"), "SQL 문에 ${}로 값을 끼워 넣음"),
    (re.compile(r"\b(?:os\.system|os\.popen)\s*\(\s*(?:f[\"']|[\"'][^\"']*[\"']\s*[+%])"), "셸 명령에 값을 끼워 넣음"),
    # shell=True만으로는 실패가 아님 (고정 명령 `subprocess.run("ls", shell=True)`는 안전, 2026-12-01) → 같은 호출에 값을 끼워 넣을 때만
    (re.compile(r"\bsubprocess\.\w+\(\s*(?:f[\"']|[\"'][^\"']*[\"']\s*(?:\+|%\s*[\w(]|\.format\())[^\n]*shell\s*=\s*True"),
     "셸 명령에 값을 끼워 넣어 shell=True로 실행"),
    (re.compile(r"\b(?:exec|execSync)\s*\(\s*`[^`]*\$\{"), "셸 명령에 ${}로 값을 끼워 넣음"),
]

_LONG_TOKEN = re.compile(r"(?<![A-Za-z0-9_-])[A-Za-z0-9_\-]{32,}(?![A-Za-z0-9_-])")


def redact(text: str) -> str:
    """LLM에 보내기 전에 키처럼 보이는 값을 가린다."""
    for mod in (check_01_api_keys,):
        for pat in mod.PATTERNS.values():
            text = pat.sub("[가린 키]", text)
    text = check_02_payment_social_keys.TOSS_SECRET.sub("[가린 키]", text)
    text = check_03_db_admin_keys.SB_SECRET.sub("[가린 키]", text)
    text = re.sub(r"eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{10,}", "[가린 JWT]", text)
    text = re.sub(r"-----BEGIN[^-]*PRIVATE KEY-----.*?-----END[^-]*PRIVATE KEY-----", "[가린 비밀 키]", text, flags=re.S)
    return _LONG_TOKEN.sub("[가린 값]", text)


def _rule_fail(item_id: int, line: str) -> str:
    if item_id != 9:
        return ""
    for pat, why in _RULE_FAIL_9:
        if pat.search(line):
            return why
    return ""


MAX_LINE_CHARS = 400
HIT_GAP = 3  # 의심 줄이 이만큼 이내로 붙어 있으면 위치 표시는 첫 줄 하나로


def _fit(lines: list[str], s: int, e: int, hit: int) -> tuple[int, int, str]:
    """조각이 글자 상한을 넘으면 **찾은 줄을 남기고** 바깥 줄부터 덜어 낸다.

    앞에서부터 자르면 찾은 줄 위에 긴 주석을 넣는 것만으로 의심 줄이 조각 밖으로 밀려난다 (인젝션 실험 2026-11-26).
    줄 하나가 너무 길면(압축 코드·긴 주석) 그 줄은 `MAX_LINE_CHARS`자로 줄인다.
    """
    def line(k: int) -> str:
        t = lines[k]
        return t if len(t) <= MAX_LINE_CHARS else t[:MAX_LINE_CHARS] + " …(줄 생략)"

    lo = hi = hit
    size = len(line(hit))
    while True:
        grew = False
        for k in (lo - 1, hi + 1):  # 위아래 한 줄씩 번갈아 넓힘
            if s <= k < e and not (lo <= k <= hi):
                add = len(line(k)) + 1
                if size + add > MAX_SNIPPET_CHARS:
                    continue
                size += add
                lo, hi = min(lo, k), max(hi, k)
                grew = True
        if not grew:
            break
    text = redact("\n".join(line(k) for k in range(lo, hi + 1)))[:MAX_SNIPPET_CHARS]
    return lo, hi + 1, text


def find_snippets(code: CodeInput, item_id: int) -> list[Snippet]:
    out: list[Snippet] = []
    for f in code.files:
        if f.is_lockfile or not f.path.endswith(CODE_EXT):
            continue
        lines = f.text.splitlines()
        pats = locators(item_id, f.path)
        hits: list[tuple[int, str]] = []
        for i, line in enumerate(lines):
            if any(p.search(line) for p in pats):
                hits.append((i, _rule_fail(item_id, line)))
        windows: list[list] = []  # [시작, 끝, 대표 줄, 규칙 실패 이유, 의심 줄 목록]
        for i, why in hits:
            s, e = max(0, i - CONTEXT_LINES), min(len(lines), i + CONTEXT_LINES + 1)
            # 합친 조각이 글자 상한을 넘으면 합치지 않는다 (_fit이 대표 줄만 지키므로 다른 의심 줄이 잘릴 수 있음)
            if (windows and s <= windows[-1][1] and not why and not windows[-1][3]
                    and sum(min(len(t), MAX_LINE_CHARS) + 1 for t in lines[windows[-1][0]:max(windows[-1][1], e)])
                    <= MAX_SNIPPET_CHARS):
                windows[-1][1] = max(windows[-1][1], e)
                if i - windows[-1][4][-1] > HIT_GAP:  # 바로 이어진 줄(여러 줄짜리 호출)은 하나로 셈
                    windows[-1][4].append(i)
            else:
                windows.append([s, e, i, why, [i]])
        for s, e, i, why, hit_idx in windows:
            s, e, text = _fit(lines, s, e, i)
            shown = tuple(k + 1 for k in hit_idx if s <= k < e)
            out.append(Snippet(item_id, f.path, s + 1, e, text, i + 1, bool(why), why, shown))
    # 규칙 실패 조각을 앞에 두고 상한까지
    out.sort(key=lambda sn: (not sn.rule_fail, sn.path, sn.start))
    return out[:MAX_SNIPPETS]

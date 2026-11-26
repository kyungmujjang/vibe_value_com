"""점검 항목 8: 과도한 권한 요청. 코드 항목 (④ 붙여넣기·⑤ 저장소).

실패 조건 (CLAUDE.md): 파일 시스템 전체 접근 등 필요 이상 권한 선언.
"필요 이상"을 규칙으로 판정할 수 있는 것만 본다 — **범위가 통째로 열린 선언**:
- 데스크톱 앱: Electron `nodeIntegration: true`·`contextIsolation: false`·`webSecurity: false`·`sandbox: false`,
  Tauri `"all": true`(allowlist) 또는 파일 범위 `"**"`·`"$HOME/**"`.
- 실행 권한: Deno `--allow-all`/`-A`, Docker `privileged: true`/`--privileged`, GitHub Actions `permissions: write-all`,
  `chmod 777`·`0o777`.
- 계정 권한(OAuth 범위): Google 드라이브 전체(`auth/drive`)·메일 전체(`https://mail.google.com/`)·`cloud-platform`,
  GitHub `repo`·`delete_repo`·`admin:*`·`write:org` (`scope` 자리에 쓴 것만). 구글 앱스 스크립트 `appsscript.json`의 oauthScopes 포함.
- 스크립트의 디스크 전체·홈 폴더 전체 훑기: `os.walk("/")`·`os.walk(Path.home())`·`glob("/**")`·`fs.readdirSync("/")` 등.

오탐 줄이기 (2026-11-26, 이 서비스 자신의 설명 글을 실패로 잡았음):
- Python 세 따옴표 설명 글(docstring) 안과 `#`·`//`·`*`로 시작하는 주석 줄은 보지 않는다 (설명·예시로 적은 설정).
- 테스트 파일(tests/·__tests__/ 폴더, test_*.py, *_test.py, *.test.js, *.spec.ts 등)은 보지 않는다: 배포되지 않고 일부러 위험한 예시를 넣는 곳.
- 종류별로 의미 있는 파일에서만 본다: Electron은 `electron`을 불러오는 파일, Tauri는 tauri.conf.json·capabilities/,
  Deno·Docker는 설정·스크립트 파일(deno.json·package.json·Dockerfile·compose·.sh·.yml·Makefile), GitHub Actions는 워크플로 파일.

판정:
- 위 중 하나라도 있으면 실패 (위치·종류를 근거로).
- 권한 선언은 있지만 좁으면 통과: 위 설정 파일·OAuth 범위·Actions permissions가 있으나 넓지 않음,
  브라우저 권한 요청(위치·카메라·마이크·알림·클립보드 읽기·폴더 선택)은 브라우저가 사용자 동의를 따로 받으므로 통과로 보고 근거에 위치만 적는다.
- 권한 선언이 아예 없으면 해당 없음 (⑤). ④ 붙여넣기는 설정 파일을 안 붙여 넣었을 수 있어 **미점검**.
"""
from __future__ import annotations

import re
from pathlib import PurePosixPath

from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 8
MAX_SHOWN = 8

# (종류, 정규식, 설명)
BROAD: list[tuple[str, re.Pattern[str], str]] = [
    ("Electron", re.compile(r"\bnodeIntegration\s*:\s*true\b"), "화면 코드가 PC 파일·명령에 바로 접근 (nodeIntegration: true)"),
    ("Electron", re.compile(r"\bcontextIsolation\s*:\s*false\b"), "화면과 앱 내부를 분리하지 않음 (contextIsolation: false)"),
    ("Electron", re.compile(r"\bwebSecurity\s*:\s*false\b"), "브라우저 보안 정책을 끔 (webSecurity: false)"),
    ("Electron", re.compile(r"\bsandbox\s*:\s*false\b"), "샌드박스를 끔 (sandbox: false)"),
    ("Tauri", re.compile(r"\"all\"\s*:\s*true"), "Tauri 기능 전체 허용 (\"all\": true)"),
    ("Tauri", re.compile(r"\"(?:\$HOME/)?\*\*\"|\"\$HOME/\*\""), "파일 범위를 전체(** 또는 $HOME/**)로 허용"),
    ("Deno", re.compile(r"\bdeno\s+(?:run|serve|task)?[^\n\"']*?(?:--allow-all|\s-A\b)"), "Deno 모든 권한 허용 (--allow-all / -A)"),
    ("Docker", re.compile(r"\bprivileged\s*:\s*true\b|--privileged\b"), "컨테이너에 호스트 전체 권한 (privileged)"),
    ("GitHub Actions", re.compile(r"(?m)^\s*permissions\s*:\s*write-all\b"), "워크플로에 저장소 쓰기 권한 전체 (write-all)"),
    ("파일 권한", re.compile(r"\bchmod\s+(?:-R\s+)?777\b|\b(?:os|fs)\.chmod(?:Sync)?\([^)]*\b0o?777\b"), "누구나 읽고 쓰고 실행 (777)"),
    ("Google 계정", re.compile(r"https://www\.googleapis\.com/auth/drive(?![.\w/])"), "구글 드라이브 전체 권한 (drive.file·readonly로 좁힐 수 있음)"),
    ("Google 계정", re.compile(r"https://mail\.google\.com/?(?=[\"'`\s,\]])"), "Gmail 전체 권한"),
    ("Google 계정", re.compile(r"https://www\.googleapis\.com/auth/cloud-platform(?![.\w])"), "구글 클라우드 전체 권한"),
    ("GitHub 계정", re.compile(r"""(?i)\bscopes?["']?\s*[:=]\s*\[?\s*["'`][^"'`\n]*(?<![\w:])(?:repo|delete_repo|admin:\w+|write:org)(?![\w:])"""),
     "GitHub 저장소·조직 전체 권한 (public_repo·read:user 등으로 좁힐 수 있음)"),
    ("디스크 전체", re.compile(r"""\bos\.walk\(\s*(?:["']/["']|["']~["']|os\.path\.expanduser\(\s*["']~["']\s*\)|(?:str\()?Path\.home\(\)\)?)\s*\)"""),
     "디스크 루트나 홈 폴더 전체를 훑음"),
    ("디스크 전체", re.compile(r"""\b(?:glob\.glob|glob|iglob)\(\s*["'](?:/|~/?)\*\*"""), "디스크 루트나 홈 폴더 전체를 훑음"),
    ("디스크 전체", re.compile(r"""\b(?:Path\(\s*["']/["']\s*\)|Path\.home\(\))\.r?glob\("""), "디스크 루트나 홈 폴더 전체를 훑음"),
    ("디스크 전체", re.compile(r"""\bfs\.(?:readdir|readdirSync|promises\.readdir)\(\s*(?:["']/["']|os\.homedir\(\))"""), "디스크 루트나 홈 폴더 전체를 훑음"),
]

# 권한 선언이 있다는 표시 (넓지 않으면 통과). 브라우저 권한 요청은 사용자 동의를 따로 받으므로 통과 근거로만.
DECLARED: list[tuple[str, re.Pattern[str]]] = [
    ("Electron 설정", re.compile(r"\bwebPreferences\s*:")),
    # $scope 같은 변수와 구분: 실제 OAuth 범위 값이 있어야 선언으로 봄
    ("OAuth 범위", re.compile(r"""(?i)\boauthScopes\b|\bscopes?["']?\s*[:=]\s*\[?\s*["'`][^"'`\n]*(?:\bopenid\b|\bemail\b|\bprofile\b|\bread:\w+|\buser\b|public_repo|account_email|profile_nickname|googleapis\.com/auth)""")),
    ("GitHub Actions 권한", re.compile(r"(?m)^\s*permissions\s*:")),
    ("브라우저 위치 요청", re.compile(r"\bnavigator\.geolocation\.")),
    ("브라우저 카메라·마이크 요청", re.compile(r"\bgetUserMedia\s*\(")),
    ("브라우저 알림 요청", re.compile(r"\bNotification\.requestPermission\s*\(")),
    ("브라우저 클립보드 읽기", re.compile(r"\bnavigator\.clipboard\.read(?:Text)?\s*\(")),
    ("브라우저 폴더 선택", re.compile(r"\bshowDirectoryPicker\s*\(")),
]
CONFIG_FILES = {"tauri.conf.json": "Tauri 설정", "appsscript.json": "앱스 스크립트 설정", "docker-compose.yml": "Docker 설정",
                "docker-compose.yaml": "Docker 설정", "compose.yml": "Docker 설정", "compose.yaml": "Docker 설정",
                "deno.json": "Deno 설정", "deno.jsonc": "Deno 설정"}
DOC_EXT = {".md", ".markdown", ".txt", ".rst", ".adoc"}  # 설명서에 "쓰지 마세요"로 적은 설정은 선언이 아님
NOT_COMPLETE = "붙여 넣은 파일에서 권한 선언을 찾지 못함 — 설정 파일을 안 붙여 넣었을 수 있어 미점검"


def _line(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


_TEST_FILE = re.compile(r"(?:^|/)(?:tests?|__tests__|spec)/|(?:^|/)test_[^/]*\.py$|_test\.py$|\.(?:test|spec)\.[cm]?[jt]sx?$")
_ELECTRON = re.compile(r"""require\(\s*["']electron["']\s*\)|from\s+["']electron["']""")
_SCRIPT_FILES = {"deno.json", "deno.jsonc", "package.json", "Dockerfile", "Makefile", "docker-compose.yml",
                 "docker-compose.yaml", "compose.yml", "compose.yaml"}
_SCRIPT_EXT = {".sh", ".bash", ".yml", ".yaml", ".toml"}
_PY_DOC = re.compile(r'"""[\s\S]*?"""|\'\'\'[\s\S]*?\'\'\'')
_COMMENT_LINE = re.compile(r"^\s*(?:#|//|\*|/\*)")


def _applies(kind: str, path: str, text: str) -> bool:
    p = PurePosixPath(path)
    if kind == "Tauri":
        return p.name == "tauri.conf.json" or "capabilities" in p.parts
    if kind == "Electron":
        return bool(_ELECTRON.search(text))
    if kind in ("Deno", "Docker"):
        return p.name in _SCRIPT_FILES or p.suffix.lower() in _SCRIPT_EXT
    if kind == "GitHub Actions":
        return p.parts[:2] == (".github", "workflows")
    return True


def _ignored_spans(path: str, text: str) -> list[tuple[int, int]]:
    return [m.span() for m in _PY_DOC.finditer(text)] if path.endswith((".py", ".ipynb")) else []


def _in_comment(text: str, pos: int, spans: list[tuple[int, int]]) -> bool:
    if any(a <= pos < b for a, b in spans):
        return True
    start = text.rfind("\n", 0, pos) + 1
    return bool(_COMMENT_LINE.match(text[start:pos + 1]))


def scan(code: CodeInput) -> tuple[list[str], list[str]]:
    """(넓은 권한 근거, 권한 선언 위치)."""
    broad, declared = [], []
    for path, text in code.sources():
        if PurePosixPath(path).suffix.lower() in DOC_EXT or _TEST_FILE.search(path):
            continue
        name = PurePosixPath(path).name
        if name in CONFIG_FILES:
            declared.append(f"{CONFIG_FILES[name]}: {path}")
        if PurePosixPath(path).parts[:2] == (".github", "workflows"):
            declared.append(f"GitHub Actions: {path}")
        spans = _ignored_spans(path, text)
        for kind, pat, why in BROAD:
            if not _applies(kind, path, text):
                continue
            for m in pat.finditer(text):
                if not _in_comment(text, m.start(), spans):
                    broad.append(f"{path}:{_line(text, m.start())} — {kind}: {why}")
        for kind, pat in DECLARED:
            if kind == "GitHub Actions 권한" and not _applies("GitHub Actions", path, text):
                continue
            m = next((m for m in pat.finditer(text) if not _in_comment(text, m.start(), spans)), None)
            if m:
                declared.append(f"{kind}: {path}:{_line(text, m.start())}")
    return broad, declared


def check(code: CodeInput, **_: object) -> CheckResult:
    broad, declared = scan(code)
    if broad:
        more = [f"그 밖에 {len(broad) - MAX_SHOWN}곳 더"] if len(broad) > MAX_SHOWN else []
        return CheckResult(ITEM_ID, Status.FAIL, broad[:MAX_SHOWN] + more)
    if declared:
        return CheckResult(ITEM_ID, Status.PASS, ["권한 선언은 있지만 범위가 통째로 열린 것은 없음"] + declared[:MAX_SHOWN])
    if not code.complete:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_COMPLETE])
    return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, ["권한을 선언하거나 요청하는 코드·설정이 없음"])

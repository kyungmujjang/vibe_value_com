"""점검 항목 4: 비밀값이 git 기록·`.env` 파일에 남음. 코드 항목 (zip·붙여넣기·저장소).

실패 조건 (CLAUDE.md): 전체 커밋 이력에서 1~3번 패턴 또는 `.env` 파일 발견.
- 지금 보는 것 (2026-11-26): **프로젝트(zip·붙여 넣은 파일)에 값이 채워진 `.env`류 파일이 들어 있음** → 실패.
  `.env`, `.env.local`, `.env.production` 등과 Streamlit `.streamlit/secrets.toml`. `.env.example`·`.sample`·`.template`은 설명용이라 제외.
  값이 비었거나 자리표시(your_…, xxx, <…>, ${…})뿐이면 실패로 보지 않는다.
  근거에는 파일 이름과 **변수 이름만** (값은 한 글자도 내보내지 않음).
- **git 기록 (2026-11-27 추가, 정밀 점검만 — `history=True`)**: 입력에 `.git`이 있으면(⑤ 저장소, 또는 `.git`째 묶은 zip)
  refs에서 닿는 커밋 전부의 파일 내용을 `scanner.git_history`로 읽어(`git` 명령 실행 없음) 두 가지를 본다.
  ① 지금(HEAD) 파일에는 없는 옛 내용에서 1~3번 키 패턴 → "지웠지만 기록에 남음" (지금 파일의 키는 1~3번이 따로 잡으므로 중복 감점 안 함)
  ② 어느 커밋에든 값이 채워진 `.env`류·secrets.toml이 들어감 → "커밋됨" (지금은 지웠어도 기록에 남음)
  기록을 다 읽었는데 없으면 통과, 상한에 걸리거나 깨졌으면 확인 불가. GitHub "Download ZIP"에는 `.git`이 없어 미점검.
- 무료 빠른 점검(`history=False`)은 지금 파일의 `.env`만 본다 → 무료에서 찾은 것은 정밀에서도 찾는다.
"""
from __future__ import annotations

import re
from pathlib import PurePosixPath

from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 4
_ENV_NAME = re.compile(r"^\.env(?:\.[\w.-]+)?$")
_NOT_REAL = re.compile(r"(?i)example|sample|template|dist|defaults?$")
_LINE = re.compile(r"^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*[=:][ \t]*(.*?)[ \t]*$", re.M)  # \s는 줄바꿈까지 삼켜 빈 값 다음 줄을 값으로 읽었음
_PLACEHOLDER = re.compile(r"(?i)^[\"']?(?:|your[_-].*|.*example.*|x{3,}|\*+|<.*>|\$\{.*\}|changeme|todo|none|null|false|true|\d{1,5})[\"']?$")
NOT_CHECKED = "git 기록이 입력에 없어 미점검 (값이 채워진 .env 파일은 프로젝트에 없음) — .git 폴더째 묶은 zip이나 저장소 연결이면 기록까지 봄"
NOT_CHECKED_FREE = "git 기록은 정밀 점검에서 봄 (값이 채워진 .env 파일은 프로젝트에 없음)"
MAX_EVIDENCE = 6


def is_secret_file(path: str) -> bool:
    name = PurePosixPath(path).name
    is_env = _ENV_NAME.match(name) and not _NOT_REAL.search(name)
    return bool(is_env or (name == "secrets.toml" and ".streamlit" in PurePosixPath(path).parts))


def filled_keys(text: str) -> list[str]:
    return [k for k, v in _LINE.findall(text) if not _PLACEHOLDER.match(v.split(" #")[0].strip())]


def secret_files(code: CodeInput) -> list[tuple[str, list[str]]]:
    out = []
    for f in code.files:
        if is_secret_file(f.path):
            filled = filled_keys(f.text)
            if filled:
                out.append((f.path, filled))
    return out


def _names(keys: list[str]) -> str:
    return f"변수 {len(keys)}개: {', '.join(keys[:5])}{' 등' if len(keys) > 5 else ''}"


def history_findings(code: CodeInput) -> tuple[list[str], list[str]]:
    """(문제 근거, 참고) — git 기록에서. 읽지 못하면 GitReadError."""
    from scanner.checks import check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys
    from scanner.code_input import LOCKFILES, _normalize, _skip
    from scanner.git_history import load, walk

    hist = walk(load(code.git_files or {}))
    env_hits: dict[str, tuple[str, list[str]]] = {}
    old_texts: list[tuple[str, str]] = []
    for b in hist.blobs:
        body = hist.texts.get(b.sha)
        if body is None or _skip(b.path) or PurePosixPath(b.path).name in LOCKFILES:
            continue
        text = _normalize(b.path, body.decode("utf-8", errors="replace"))
        if is_secret_file(b.path):
            keys = filled_keys(text)
            if keys and b.path not in env_hits:
                env_hits[b.path] = (b.commit, keys)
            continue
        if b.sha not in hist.head_blobs:  # 지금 파일의 키는 1~3번이 잡는다 (중복 감점 안 함)
            old_texts.append((f"커밋 {b.commit}의 {b.path}", text))
    problems = [f"{path}: 값이 채워진 비밀값 파일이 git 기록에 들어감 (처음 본 커밋 {commit}, {_names(keys)})"
                " — 파일을 지워도 기록에 남아 저장소를 공유하면 같이 나감"
                for path, (commit, keys) in env_hits.items()]
    # 지금 파일에도 있는 키는 1~3번이 이미 잡았으므로 뺀다 — 옛 내용에서만 보이는 키만.
    # 같은 키인지는 값의 지문으로 (2026-12-01: 가린 값 앞 10자 비교는 앞이 같은 다른 키를 놓쳤음, 브라우저판과 같은 기준)
    from scanner.checks._secrets import Findings
    now = Findings()
    for mod in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys):
        mod.scan_texts(code.sources(), found=now)
    old = Findings()
    for mod in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys):
        if old_texts:
            mod.scan_texts(old_texts, found=old)
    problems += [f"지금 파일에는 없지만 git 기록에 남은 키 — {kind} 노출: {shown} (위치: {', '.join(origins)})"
                 for fp, (kind, shown, origins) in old.items() if fp not in now.fingerprints()]
    notes = [f"git 기록: 커밋 {hist.commits}개, 서로 다른 파일 내용 {len(hist.blobs)}개 확인"]
    if hist.truncated:
        notes.append("커밋이 너무 많아 일부만 봄")
    return problems, notes


def check(code: CodeInput, history: bool = True, **_: object) -> CheckResult:
    """history=False = 무료 빠른 점검 (지금 파일의 .env만)."""
    found = [f"{path}: 값이 채워진 비밀값 파일이 프로젝트에 들어 있음 ({_names(keys)})"
             " — 이 묶음을 공유·업로드하면 키가 같이 나감. .gitignore에 넣고 키는 재발급 권장" for path, keys in secret_files(code)]
    if not history:
        return CheckResult(ITEM_ID, Status.FAIL, found) if found else CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_CHECKED_FREE])
    if code.git_error:
        return CheckResult(ITEM_ID, Status.FAIL if found else Status.UNKNOWN, found + [f"git 기록을 읽지 못함 ({code.git_error})"])
    if code.git_files is None:
        return CheckResult(ITEM_ID, Status.FAIL, found) if found else CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_CHECKED])
    from scanner.git_history import GitReadError

    try:
        problems, notes = history_findings(code)
    except GitReadError as e:
        return CheckResult(ITEM_ID, Status.FAIL if found else Status.UNKNOWN, found + [f"git 기록을 읽지 못함 ({e})"])
    problems = found + problems
    if problems:
        extra = [f"그 밖에 {len(problems) - MAX_EVIDENCE}곳"] if len(problems) > MAX_EVIDENCE else []
        return CheckResult(ITEM_ID, Status.FAIL, problems[:MAX_EVIDENCE] + extra + notes)
    if len(notes) > 1:  # 일부만 봄 → 없다고 단정하지 않음
        return CheckResult(ITEM_ID, Status.UNKNOWN, notes)
    return CheckResult(ITEM_ID, Status.PASS, ["git 기록과 프로젝트에서 비밀값 파일·지운 키를 찾지 못함"] + notes)

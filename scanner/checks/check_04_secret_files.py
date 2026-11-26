"""점검 항목 4: 비밀값이 git 기록·`.env` 파일에 남음. 코드 항목 (zip·붙여넣기·저장소).

실패 조건 (CLAUDE.md): 전체 커밋 이력에서 1~3번 패턴 또는 `.env` 파일 발견.
- 지금 보는 것 (2026-11-26): **프로젝트(zip·붙여 넣은 파일)에 값이 채워진 `.env`류 파일이 들어 있음** → 실패.
  `.env`, `.env.local`, `.env.production` 등과 Streamlit `.streamlit/secrets.toml`. `.env.example`·`.sample`·`.template`은 설명용이라 제외.
  값이 비었거나 자리표시(your_…, xxx, <…>, ${…})뿐이면 실패로 보지 않는다.
  근거에는 파일 이름과 **변수 이름만** (값은 한 글자도 내보내지 않음).
- git 커밋 이력은 아직 안 본다 (GitHub "Download ZIP"에는 `.git`이 없고, 저장소 연결은 유료 ⑤). `.env`가 없으면 → 미점검.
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
NOT_CHECKED = "git 기록은 저장소를 연결해야 볼 수 있어 미점검 (값이 채워진 .env 파일은 프로젝트에 없음)"


def secret_files(code: CodeInput) -> list[tuple[str, list[str]]]:
    out = []
    for f in code.files:
        name = f.name
        is_env = _ENV_NAME.match(name) and not _NOT_REAL.search(name)
        is_streamlit = name == "secrets.toml" and ".streamlit" in PurePosixPath(f.path).parts
        if not (is_env or is_streamlit):
            continue
        filled = [k for k, v in _LINE.findall(f.text) if not _PLACEHOLDER.match(v.split(" #")[0].strip())]
        if filled:
            out.append((f.path, filled))
    return out


def check(code: CodeInput, **_: object) -> CheckResult:
    found = secret_files(code)
    if found:
        return CheckResult(ITEM_ID, Status.FAIL, [
            f"{path}: 값이 채워진 비밀값 파일이 프로젝트에 들어 있음 (변수 {len(keys)}개: {', '.join(keys[:5])}{' 등' if len(keys) > 5 else ''})"
            " — 이 묶음을 공유·업로드하면 키가 같이 나감. .gitignore에 넣고 키는 재발급 권장"
            for path, keys in found])
    return CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_CHECKED])

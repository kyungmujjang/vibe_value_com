"""점검 항목 22: 라이선스 표시 없음. **⑤ 저장소 전체에서만** (④ 붙여넣기는 미점검).

실패 조건 (CLAUDE.md): LICENSE 파일 없음.
- 저장소 맨 위의 LICENSE·LICENCE·COPYING·UNLICENSE(확장자 .md·.txt 포함, 대소문자 무관) 파일이 있으면 통과.
- `package.json`의 `license` 필드는 인정하지 않는다: `npm init` 기본값(ISC)으로 저절로 들어가는 경우가 많아
  만든 사람이 고른 라이선스라는 근거가 약하다. 대신 근거에 참고로 적는다.
- 빈 LICENSE 파일(공백뿐)은 표시가 없는 것으로 본다.
"""
from __future__ import annotations

import json
import re
from pathlib import PurePosixPath

from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 22
NOT_COMPLETE = "붙여 넣은 파일만으로는 저장소에 LICENSE가 없는지 알 수 없어 미점검 (GitHub 저장소 연결 시 점검)"
_LICENSE = re.compile(r"(?i)^(?:licen[cs]e|copying|unlicense)(?:[.-][\w.-]*)?$")


def _package_license(code: CodeInput) -> str:
    for f in code.files:
        if f.path == "package.json":
            try:
                v = json.loads(f.text).get("license")
            except (ValueError, AttributeError):
                return ""
            return v if isinstance(v, str) else ""
    return ""


def check(code: CodeInput, **_: object) -> CheckResult:
    if not code.complete:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_COMPLETE])
    files = [f for f in code.files if len(PurePosixPath(f.path).parts) == 1 and _LICENSE.match(f.name) and f.text.strip()]
    if files:
        return CheckResult(ITEM_ID, Status.PASS, [f"라이선스 파일 있음: {files[0].path}"])
    ev = ["저장소 맨 위에 LICENSE 파일이 없음 — 남이 이 코드를 써도 되는지 알 수 없음"]
    pkg = _package_license(code)
    if pkg:
        ev.append(f"참고: package.json에 license \"{pkg}\" 필드만 있음 (npm init 기본값일 수 있어 파일로 인정하지 않음)")
    return CheckResult(ITEM_ID, Status.FAIL, ev)

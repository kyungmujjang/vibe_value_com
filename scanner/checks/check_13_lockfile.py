"""점검 항목 13: 라이브러리 버전 미고정.

실패 조건 (CLAUDE.md): lockfile 없음.
- 의존성 목록(package.json의 dependencies·devDependencies, requirements.txt 등)이 없을 때:
  코드가 외부 패키지를 부르면(21번과 같은 판정) lockfile도 없는 것이므로 ⑤에서는 실패(④에서는 확인 불가), 안 부르면 해당 없음.
- npm: package-lock.json·yarn.lock·pnpm-lock.yaml·bun.lock(b) 중 하나.
- Python: poetry.lock·Pipfile.lock·uv.lock, 또는 requirements.txt의 모든 줄이 `==`로 고정돼 있으면 고정된 것으로 본다.
- ④ 붙여넣기에서 lockfile이 안 보이면 **확인 불가** (안 붙여 넣었을 수 있음). ⑤ 저장소 전체에서 없으면 실패.
"""
from __future__ import annotations

import json
import re
from typing import Optional

from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 13
NPM_LOCKS = ("package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb", "npm-shrinkwrap.json")
PY_LOCKS = ("poetry.lock", "Pipfile.lock", "uv.lock")
REQ_FILE = re.compile(r"requirements(?:[-_.][\w-]+)?\.txt")
_REQ_LINE = re.compile(r"^\s*([A-Za-z0-9][A-Za-z0-9._-]*)(\[[^\]]*\])?\s*(.*)$")


def npm_has_deps(ci: CodeInput) -> bool:
    for f in ci.find("package.json"):
        try:
            data = json.loads(f.text)
        except ValueError:
            continue
        if isinstance(data, dict) and (data.get("dependencies") or data.get("devDependencies")):
            return True
    return False


def requirements_lines(ci: CodeInput) -> list[str]:
    lines = []
    for f in ci.files:
        if REQ_FILE.fullmatch(f.name):
            for raw in f.text.splitlines():
                line = raw.split("#", 1)[0].strip()
                if line and not line.startswith(("-", "git+", "http")):
                    lines.append(line)
    return lines


def _has(ci: CodeInput, names: tuple[str, ...]) -> Optional[str]:
    for n in names:
        if ci.find(n):
            return n
    return None


def check(code: CodeInput) -> CheckResult:
    results = []
    if npm_has_deps(code):
        lock = _has(code, NPM_LOCKS)
        results.append(("npm", lock, "package.json에 의존성이 있는데 lockfile(package-lock.json 등) 없음"))
    reqs = requirements_lines(code)
    pyproject = bool(code.find("pyproject.toml") or code.find("Pipfile"))
    if reqs or pyproject:
        lock = _has(code, PY_LOCKS)
        if not lock and reqs and all("==" in r for r in reqs):
            lock = "requirements.txt (모든 버전 == 고정)"
        unpinned = [r for r in reqs if "==" not in r]
        why = "Python 의존성 버전이 고정되지 않음" + (f" ({', '.join(unpinned[:3])})" if unpinned else " (lockfile 없음)")
        results.append(("Python", lock, why))
    if not results:
        from scanner.checks.check_21_portability import external_imports

        ext = external_imports(code)
        if not ext:
            return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, ["의존성 목록 없음, 외부 패키지도 쓰지 않음"])
        why = f"외부 패키지를 쓰는데({', '.join(ext[:5])}) 의존성 목록도 lockfile도 없음"
        if not code.complete:
            return CheckResult(ITEM_ID, Status.UNKNOWN, [why, "붙여 넣은 파일에 의존성 목록이 없음 — 있다면 같이 넣어 주세요"])
        return CheckResult(ITEM_ID, Status.FAIL, [why])
    missing = [why for _, lock, why in results if not lock]
    if not missing:
        return CheckResult(ITEM_ID, Status.PASS, [f"{kind}: {lock}" for kind, lock, _ in results])
    if not code.complete:
        return CheckResult(ITEM_ID, Status.UNKNOWN, missing + ["붙여 넣은 파일에 lockfile이 없음 — 있다면 같이 넣어 주세요"])
    return CheckResult(ITEM_ID, Status.FAIL, missing)

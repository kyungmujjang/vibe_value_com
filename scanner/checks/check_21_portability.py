"""점검 항목 21: 다른 PC에서 실행 불가.

실패 조건 (CLAUDE.md): 내 PC 절대 경로가 박혀 있음, 의존성 목록 없음.
1. 내 PC 절대 경로: `/Users/이름/…`, `/home/이름/…`, `C:\\Users\\이름\\…` (자리표시 이름 제외). lockfile은 검사하지 않는다.
2. 의존성 목록: 코드가 외부 패키지를 부르는데(JS `import 'pkg'`·`require('pkg')`, Python `import pkg`)
   package.json·requirements.txt·pyproject.toml 등이 없음.
   - ④ 붙여넣기에서는 목록 파일을 안 붙여 넣었을 수 있으므로 이 세부만 **미점검**으로 근거에 적는다.
   - JS는 node 기본 모듈·상대 경로·`http(s)://` 주소, Python은 표준 라이브러리·같은 묶음 안의 파일 이름을 뺀다.
"""
from __future__ import annotations

import re
import sys
from pathlib import PurePosixPath

from scanner.checks._code_patterns import local_paths
from scanner.code_input import JS_EXT, PY_EXT, CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 21
DEP_LISTS = ("package.json", "requirements.txt", "pyproject.toml", "Pipfile", "environment.yml", "setup.py", "setup.cfg")
DEPS_NOT_CHECKED = "의존성 목록 세부: 붙여 넣은 파일만으로는 목록 파일이 없는지 알 수 없어 미점검"

_JS_IMPORT = re.compile(r"""(?:\bimport\s+(?:[^'"`;]*?\s+from\s+)?|\bimport\(\s*|\brequire\(\s*)["']([^"'./][^"']*)["']""")
_PY_IMPORT = re.compile(r"^\s*(?:from\s+([A-Za-z_][\w]*)[\w.]*\s+import\b|import\s+([A-Za-z_][\w]*))", re.MULTILINE)
_NODE_BUILTINS = {"fs", "path", "os", "http", "https", "url", "crypto", "util", "stream", "events", "child_process",
                  "buffer", "assert", "zlib", "net", "tls", "dns", "readline", "querystring", "timers", "worker_threads",
                  "process", "module", "vm", "perf_hooks", "string_decoder", "cluster", "dgram", "v8", "async_hooks"}
_JS_EXT = JS_EXT  # .gs(구글 앱스 스크립트) 포함
_PIP_IN_NOTEBOOK = re.compile(r"(?m)^#\s*[!%]\s*pip3?\s+install\b")  # 노트북의 !pip install = 그 노트북의 의존성 목록


def external_imports(code: CodeInput) -> list[str]:
    local_py = {PurePosixPath(f.path).stem for f in code.files if f.path.endswith(PY_EXT)}
    local_py |= {PurePosixPath(f.path).parts[0] for f in code.files if len(PurePosixPath(f.path).parts) > 1}
    found = []
    for f in code.files:
        if f.is_lockfile:
            continue
        if f.path.endswith(_JS_EXT):
            for spec in _JS_IMPORT.findall(f.text):
                if spec.startswith(("http:", "https:", "node:", "data:", "/", "~", "@/", "#")):
                    continue
                name = "/".join(spec.split("/")[:2]) if spec.startswith("@") else spec.split("/")[0]
                if name not in _NODE_BUILTINS:
                    found.append(name)
        elif f.path.endswith(PY_EXT):
            for a, b in _PY_IMPORT.findall(f.text):
                mod = a or b
                if mod not in sys.stdlib_module_names and mod not in local_py and mod != "__future__":
                    found.append(mod)
    return list(dict.fromkeys(found))


def check(code: CodeInput) -> CheckResult:
    problems, notes = [], []
    paths: dict[str, list[str]] = {}
    for path, text in code.sources():
        for prefix, user in local_paths(text):
            key = prefix.replace(user, user[:1] + "***")
            paths.setdefault(key, [])
            if path not in paths[key]:
                paths[key].append(path)
    problems += [f"내 PC 절대 경로가 박혀 있음: {k} (위치: {', '.join(v)})" for k, v in paths.items()]

    ext = external_imports(code)
    has_list = any(code.find(n) for n in DEP_LISTS) or any(
        f.path.endswith(".ipynb") and _PIP_IN_NOTEBOOK.search(f.text) for f in code.files)
    if ext and not has_list:
        if code.complete:
            problems.append(f"외부 패키지를 쓰는데({', '.join(ext[:5])}) 의존성 목록(package.json·requirements.txt 등)이 없음")
        else:
            notes.append(DEPS_NOT_CHECKED)
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems + notes)
    detail = "의존성 목록 있음" if has_list else ("외부 패키지 없음" if not ext else "")
    return CheckResult(ITEM_ID, Status.PASS, [f"내 PC 절대 경로 없음{', ' + detail if detail else ''}"] + notes)

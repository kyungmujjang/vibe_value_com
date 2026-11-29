"""무료 코드 점검: 파이썬(scanner) ↔ 브라우저 JS(web/lib/check/quick.ts) 결과 대조 (2026-11-29).

실행: python3 -m eval.parity_js [정답지 저장소 경로, 기본 ../vibe_vuln_apps]
- 입력(전부 '붙여넣기'처럼, complete=False):
  ① 등급 평가 세트의 정답지 웹앱 10 + 코드 사례 12 (폴더 통째, 사례는 가짜 비밀값 채움)
  ② 두 저장소의 글자 파일 하나하나 (500KB 이하, node_modules·.git 등 제외)
  ③ 파이썬 테스트(tests/)에 적힌 시험 문자열 하나하나를 .py·.js·.gs로 (규칙마다 일부러 만든 걸리는·안 걸리는 예시가 많음)
  ④ 변형: 줄바꿈 CRLF, 노트북(.ipynb)으로 감싸 출력 칸까지, HTML <script>로 감싸기
- 비교: 항목별 상태(1·2·3·4·5·8·11·19·21·24·30·31) + 화면에 내보내는 결과(경보·등급·그 밖·다듬기) 전부. 하나라도 다르면 실패.
- 규칙 글자는 `scanner/export_js_rules.py`가 만든 rules.gen.json을 JS가 읽으므로, 여기서 다른 것은 판정 흐름 차이다.
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

from eval.fake_secrets import fill
from scanner import quick
from scanner.code_input import CodeInputError, _skip, from_directory, from_pasted

ROOT = Path(__file__).resolve().parents[1]
SKIP_TOP = {"node_modules", ".git", ".next", "__pycache__", ".venv", "dist", "build"}


def corpus(vuln: Path) -> list[dict]:
    cases = []
    if vuln.is_dir():
        for d in sorted((vuln / "apps").iterdir()) + sorted((vuln / "code_cases").iterdir()):
            code = from_directory(d)
            if d.parent.name == "code_cases":
                code = fill(code)
            cases.append({"name": f"폴더 {d.name}", "files": [[f.path, f.text] for f in code.files]})
            for f in code.files:  # 채운 가짜 비밀값이 든 파일 하나씩도
                cases.append({"name": f"{d.name}/{f.path}", "files": [[f.path, f.text]]})
    for base in [ROOT] + ([vuln] if vuln.is_dir() else []):
        for p in sorted(base.rglob("*")):
            rel = p.relative_to(base).as_posix()
            if not p.is_file() or p.is_symlink() or set(rel.split("/")) & SKIP_TOP or _skip(rel) or p.stat().st_size > 500_000:
                continue
            raw = p.read_bytes()
            if b"\x00" in raw:
                continue
            cases.append({"name": f"{base.name}/{rel}", "files": [[rel, raw.decode("utf-8", errors="replace")]]})
    return cases


def _test_strings() -> list[str]:
    import ast
    out = []
    for f in sorted((ROOT / "tests").glob("test_*.py")):
        for node in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and 12 <= len(node.value) <= 20_000:
                out.append(node.value)
            if isinstance(node, ast.JoinedStr):  # f-문자열은 고정 부분만 이어 붙임
                parts = [v.value for v in node.values if isinstance(v, ast.Constant)]
                if sum(map(len, parts)) >= 12:
                    out.append("X".join(parts))
    return list(dict.fromkeys(out))


def variants(cases: list[dict]) -> list[dict]:
    out = []
    for i, t in enumerate(_test_strings()):
        for ext in ("py", "js", "gs", "html", "ipynb", "env"):
            name = ".env" if ext == "env" else f"t{i}.{ext}"
            out.append({"name": f"테스트 문자열 {i} ({name})", "files": [[name, t]]})
    for c in cases:
        if len(c["files"]) != 1:
            continue
        path, text = c["files"][0]
        out.append({"name": c["name"] + " [CRLF]", "files": [[path, text.replace("\n", "\r\n")]]})
        nb = {"cells": [{"cell_type": "code", "source": text.splitlines(True), "outputs": [{"text": text[:2000]}]},
                        {"cell_type": "markdown", "source": "메모"}]}
        out.append({"name": c["name"] + " [노트북]", "files": [["nb.ipynb", json.dumps(nb, ensure_ascii=False)]]})
        if path.endswith((".js", ".ts", ".mjs")):
            out.append({"name": c["name"] + " [HTML]", "files": [["index.html", f"<html><head><title>t</title></head><body><script>{text}</script></body></html>"]]})
    return out


def py_side(files: list[list[str]]) -> dict:
    try:
        code = from_pasted([tuple(f) for f in files])
    except CodeInputError as e:
        return {"error": str(e)}
    res = quick.code_results(code)
    s = quick.summarize(res, "quick_code", code=code)
    s.pop("seconds", None)
    return {"items": {str(r.item_id): r.status.value for r in res}, "summary": s}


def main(argv: list[str]) -> int:
    vuln = Path(argv[0]) if argv else ROOT.parent / "vibe_vuln_apps"
    cases = corpus(vuln)
    cases += variants(cases)
    with tempfile.TemporaryDirectory() as tmp:
        inp, out = Path(tmp) / "in.json", Path(tmp) / "out.json"
        inp.write_text(json.dumps(cases, ensure_ascii=False), encoding="utf-8")
        subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "scripts/parity.mjs", str(inp), str(out)],
                       cwd=ROOT / "web", check=True)
        js = json.loads(out.read_text(encoding="utf-8"))
    bad = 0
    fails = {}
    for c, j in zip(cases, js):
        p = py_side(c["files"])
        if "error" in p or "error" in j:
            if ("error" in p) != ("error" in j):
                bad += 1
                print(f"XX {c['name']}: 입력 오류 차이 py={p.get('error')} js={j.get('error')}")
            continue
        for k, v in p["items"].items():
            if v == "실패":
                fails[k] = fails.get(k, 0) + 1
        if p["items"] != j["items"] or p["summary"] != j["summary"]:
            bad += 1
            diff = {k: (p["items"].get(k), j["items"].get(k)) for k in set(p["items"]) | set(j["items"]) if p["items"].get(k) != j["items"].get(k)}
            print(f"XX {c['name']}: 항목 {diff or '같음'}" + ("" if p["summary"] == j["summary"] else f" / 결과 py={p['summary']} js={j['summary']}"))
    print(f"입력 {len(cases)}개, 다름 {bad}개 · 파이썬 실패 판정 수(항목별) {dict(sorted(fails.items(), key=lambda x: int(x[0])))}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

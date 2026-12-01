"""무료 코드 점검: 파이썬(scanner) ↔ 브라우저 JS(web/lib/check/quick.ts) 결과 대조 (2026-11-29).

실행: python3 -m eval.parity_js [정답지 저장소 경로, 기본 ../vibe_vuln_apps]
- 입력(전부 '붙여넣기'처럼, complete=False):
  ① 등급 평가 세트의 정답지 웹앱 10 + 코드 사례 12 (폴더 통째, 사례는 가짜 비밀값 채움)
  ② 두 저장소의 글자 파일 하나하나 (500KB 이하, node_modules·.git 등 제외)
  ③ 파이썬 테스트(tests/)에 적힌 시험 문자열 하나하나를 .py·.js·.gs로 (규칙마다 일부러 만든 걸리는·안 걸리는 예시가 많음)
  ④ 변형: 줄바꿈 CRLF, 노트북(.ipynb)으로 감싸 출력 칸까지, HTML <script>로 감싸기
  ⑤ zip(프로젝트 전체, complete=True): 정답지·사례 폴더를 zip으로 + 이 저장소 폴더들 + 까다로운 zip
     (맨 위 폴더 하나, 한글 이름, .git·node_modules·그림, 500KB 넘는 파일, 압축 폭탄, 심볼릭 링크, 암호 표시, 절대 경로·../)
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
import base64
import io
import zipfile

from scanner.code_input import CodeInputError, _skip, from_directory, from_pasted, from_zip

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


def _fake_keys() -> list[str]:
    """실행 중에 조각을 이어 만든 가짜 키 (저장소에 키 모양 글자를 두지 않음 — GitHub 비밀 키 차단 회피)."""
    a = "Q7f2LmZ9xR4tV8bN1cK6hJ3wY5pD0sGa"
    return ["sk-" + "proj-" + a, "sk-" + "ant-" + "api03-" + a, "gh" + "p_" + a + "abcd", "AK" + "IA" + "Q7F2LMZ9XR4TV8BN",
            "xox" + "b-" + "1234567890-" + a, "hf_" + a + "xy", "gl" + "pat-" + a, "test_" + "sk_" + a,
            "postgres" + "://admin:" + "S3cretPw" + "@db.prod-host.com:5432/app", "sb_" + "secret_" + a]


def variants(cases: list[dict]) -> list[dict]:
    out = []
    for i, k in enumerate(_fake_keys()):
        for ext, line in (("py", f'API_KEY = "{k}"\n'), ("js", f'const key = "{k}";\n'), ("ipynb", json.dumps({"cells": [{"cell_type": "code", "source": ["print(k)"], "outputs": [{"text": [k]}]}]})),
                          ("env", f"KEY={k}\n"), ("html", f'<html><head><title>a</title></head><script>var k="{k}"</script></html>')):
            name = ".env" if ext == "env" else f"k{i}.{ext}"
            out.append({"name": f"가짜 키 {i} ({name})", "files": [[name, line]]})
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


def _zip(files: list[tuple[str, bytes | str]], top: str = "", tweak=None) -> str:
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files:
            info = zipfile.ZipInfo(top + name)
            info.compress_type = zipfile.ZIP_DEFLATED
            if tweak:
                tweak(info)
            z.writestr(info, data)
    return base64.b64encode(b.getvalue()).decode()


def zip_cases(vuln: Path) -> list[dict]:
    out = []
    dirs = []
    if vuln.is_dir():
        dirs += sorted((vuln / "apps").iterdir()) + sorted((vuln / "code_cases").iterdir())
    dirs += [ROOT / "scanner", ROOT / "eval", ROOT / "web" / "lib", ROOT / "web" / "components"]
    for d in dirs:
        code = from_directory(d)
        if d.parent.name == "code_cases":
            code = fill(code)
        files = [(f.path, f.text) for f in code.files]
        out.append({"name": f"zip {d.name}", "zip": _zip(files, top=d.name + "/")})
        out.append({"name": f"zip {d.name} (맨 위 폴더 없음)", "zip": _zip(files)})
    base = [("app.py", "import os, requests\nk = os.environ['K']\n"), ("requirements.txt", "requests\n"), (".gitignore", ".env\n"),
            ("README.md", "# 앱\n\n## 실행\npip install -r requirements.txt\n")]
    link = lambda i: setattr(i, "external_attr", 0o120777 << 16) if i.filename.endswith("link.py") else None
    enc = lambda i: setattr(i, "flag_bits", i.flag_bits | 0x1) if i.filename.endswith("secret.py") else None
    big = "x = 1\n" * 90_000
    out += [
        {"name": "zip 한글·폴더", "zip": _zip(base + [("문서/설명.md", "가나다"), (".env.example", "K=\n")], top="내프로젝트/")},
        {"name": "zip .git·node_modules·그림", "zip": _zip(base + [(".git/config", "[core]"), ("node_modules/a/index.js", "x"), ("logo.png", b"\x89PNG\x00")])},
        {"name": "zip 큰 파일·폭탄", "zip": _zip(base + [("big.py", big), ("bomb.txt", "0" * 3_000_000)])},
        {"name": "zip 심볼릭 링크", "zip": _zip(base + [("link.py", "/etc/passwd")], tweak=link)},
        {"name": "zip 암호 표시", "zip": _zip(base + [("secret.py", "x")], tweak=enc)},
        {"name": "zip 절대 경로", "zip": _zip([("/etc/a.py", "x")])},
        {"name": "zip ../", "zip": _zip([("a/../../b.py", "x")])},
        {"name": "zip 아님", "zip": base64.b64encode(b"hello").decode()},
        {"name": "zip lockfile 없음", "zip": _zip([("package.json", '{"dependencies":{"a":"1"}}'), ("index.js", "import a from 'a'")])},
        {"name": "zip lockfile 있음", "zip": _zip([("package.json", '{"dependencies":{"a":"1"}}'), ("package-lock.json", "{}"), ("index.js", "import a from 'a'")])},
    ]
    return out


def _git_zip(steps: list, gc: bool = False, top: str = "", corrupt: bool = False) -> str:
    """git 저장소를 만들어 `.git`째 zip으로 (4번 git 기록 대조용, 2026-12-01). 개발 전용 — 서비스는 git 명령을 실행하지 않음."""
    import os
    env = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t",
           "GIT_COMMITTER_EMAIL": "t@example.com", "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
    with tempfile.TemporaryDirectory() as d:
        r = Path(d)
        run = lambda *a: subprocess.run(["git", *a], cwd=r, env=env, check=True, capture_output=True)
        run("init", "-q", "-b", "main")
        for files, rm in steps:
            for name, text in files.items():
                (r / name).parent.mkdir(parents=True, exist_ok=True)
                (r / name).write_text(text)
            for name in rm:
                run("rm", "-q", name)
            run("add", "-A")
            run("commit", "-q", "--allow-empty", "-m", "c")
        if gc:
            run("gc", "-q", "--aggressive")
        out = []
        for p in sorted(r.rglob("*")):
            if p.is_file():
                data = p.read_bytes()
                if corrupt and p.suffix == ".pack":
                    data = data[: len(data) // 2]
                out.append((p.relative_to(r).as_posix(), data))
    return _zip(out, top=top)


def git_cases() -> list[dict]:
    k = _fake_keys()
    app = lambda v: {"app.py": f'import os\nKEY = "{v}"\n'}
    clean = {"app.py": "import os\nKEY = os.environ['KEY']\n", "README.md": "# 앱\n" + "설명 줄\n" * 50}
    big = {f"src/m{i}.js": f"export const v{i} = {i};\n" + "// 주석 줄\n" * 200 for i in range(30)}
    out = []
    for gc in (False, True):
        tag = " (gc)" if gc else ""
        out += [
            {"name": "git 깨끗함" + tag, "zip": _git_zip([(clean, []), ({**clean, "b.py": "x = 1\n"}, [])], gc)},
            {"name": "git 옛 키 지움" + tag, "zip": _git_zip([(app(k[0]), []), (clean, [])], gc)},
            {"name": "git 키 지금도 있음" + tag, "zip": _git_zip([(app(k[0]), []), ({**app(k[0]), "b.py": "x\n"}, [])], gc)},
            {"name": "git 앞이 같은 다른 키" + tag, "zip": _git_zip([(app(k[0][:-4] + "ZZZZ"), []), (app(k[0]), [])], gc)},
            {"name": "git .env 커밋 후 지움" + tag, "zip": _git_zip([({**clean, ".env": "DB_PASSWORD=s3cretValue9\n"}, []), (clean, [".env"])], gc)},
            {"name": "git 여러 키·파일" + tag, "zip": _git_zip([({**big, **app(k[3])}, []), ({**big, "src/m1.js": "x\n", **app(k[8])}, []), (clean, [])], gc, top="proj/")},
            {"name": "git 빈 .env.example" + tag, "zip": _git_zip([({**clean, ".env.example": "KEY=\n"}, [])], gc)},
        ]
    out.append({"name": "git 깨진 묶음", "zip": _git_zip([(app(k[1]), []), (clean, [])], gc=True, corrupt=True)})
    for repo in (ROOT, ROOT.parent / "vibe_vuln_apps"):
        if (repo / ".git").is_dir():  # 실제 저장소 기록 (zip 상한 안이면)
            files = []
            for p in sorted((repo / ".git").rglob("*")):
                rel = p.relative_to(repo).as_posix()
                if p.is_file() and not p.is_symlink():
                    files.append((rel, p.read_bytes()))
            files += [("README.md", "x")]
            z = _zip(files)
            if len(base64.b64decode(z)) < 20_000_000:
                out.append({"name": f"git 실제 {repo.name}", "zip": z})
    return out


def py_side(files: list[list[str]] | None = None, zip_b64: str | None = None) -> dict:
    try:
        code = from_zip(base64.b64decode(zip_b64)) if zip_b64 is not None else from_pasted([tuple(f) for f in files])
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
    cases += zip_cases(vuln)
    cases += git_cases()
    with tempfile.TemporaryDirectory() as tmp:
        inp, out = Path(tmp) / "in.json", Path(tmp) / "out.json"
        inp.write_text(json.dumps(cases, ensure_ascii=False), encoding="utf-8")
        subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "scripts/parity.mjs", str(inp), str(out)],
                       cwd=ROOT / "web", check=True)
        js = json.loads(out.read_text(encoding="utf-8"))
    bad = 0
    fails = {}
    for c, j in zip(cases, js):
        p = py_side(c.get("files"), c.get("zip"))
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

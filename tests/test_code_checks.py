"""코드 입력(④·⑤)과 코드 항목 12·13·19·21 테스트. 인터넷 없이 돈다 (12번은 가짜 저장소 응답)."""
import json

import pytest

from scanner import code_checks
from scanner.checks import check_12_packages as c12
from scanner.checks import check_13_lockfile as c13
from scanner.checks import check_19_personal_info_in_code as c19
from scanner.checks import check_21_portability as c21
from scanner.code_input import CodeInputError, from_directory, from_pasted
from scanner.result import CheckResult, Status

PKG = json.dumps({"dependencies": {"@supabase/supabase-js": "^2.45.0"}, "devDependencies": {"vite": "^7.1.0"}})
LOCK = json.dumps({"lockfileVersion": 3, "packages": {
    "": {}, "node_modules/@supabase/supabase-js": {"version": "2.45.4"}, "node_modules/vite": {"version": "7.1.2"},
    "node_modules/vite/node_modules/esbuild": {"version": "0.1.0"}, "node_modules/@grpc/grpc-js": {"version": "1.8.0"}}})


def repo(files):
    ci = from_pasted(files)
    ci.complete = True
    return ci


# --- 입력 ---

def test_pasted_input_limits_and_skips():
    ci = from_pasted([("node_modules/x/index.js", "x"), ("src/main.js", "ok"), ("public/og.png", "b")])
    assert [f.path for f in ci.files] == ["src/main.js"] and not ci.complete
    with pytest.raises(CodeInputError):
        from_pasted([("a.bin", "a\x00b")])
    with pytest.raises(CodeInputError):
        from_pasted([("../../etc/passwd", "x")])
    with pytest.raises(CodeInputError):
        from_pasted([("big.js", "x" * 600_000)])


def test_directory_input_ignores_symlinks(tmp_path):
    (tmp_path / "a.js").write_text("ok")
    (tmp_path / "link.js").symlink_to("/etc/hostname")
    assert [f.path for f in from_directory(tmp_path).files] == ["a.js"]


def test_run_includes_key_checks_on_pasted_code():
    key = "sk" + "-proj-" + "FAKE" + "x" * 28
    results = code_checks.run(from_pasted([("app.py", f'OPENAI_API_KEY = "{key}"')]))
    assert results[0].item_id == 1 and results[0].status is Status.FAIL
    assert key not in " ".join(results[0].evidence)
    assert [r.item_id for r in results] == [1, 2, 3, 4, 8, 12, 13, 19, 20, 21, 22, 29, 30, 31, 5, 9, 11]
    # LLM 없이도 5·11번은 규칙으로 확실한 것만 (2026-12-01): AI 호출 없음 → 5 해당 없음, 삭제 코드 없음 → 11 통과, 9는 LLM만
    assert [r.status for r in results[-3:]] == [Status.NOT_APPLICABLE, Status.NOT_CHECKED, Status.PASS]


# --- 13번 ---

def test_13_lockfile_present_passes():
    assert c13.check(repo([("package.json", PKG), ("package-lock.json", LOCK)])).status is Status.PASS


def test_13_missing_lockfile_fails_in_repo_unknown_in_paste():
    assert c13.check(repo([("package.json", PKG)])).status is Status.FAIL
    r = c13.check(from_pasted([("package.json", PKG)]))
    assert r.status is Status.UNKNOWN and "같이 넣어" in r.evidence[-1]


def test_13_python_pins():
    assert c13.check(repo([("requirements.txt", "flask==3.0.0\nrequests==2.32.3 # http\n")])).status is Status.PASS
    r = c13.check(repo([("requirements.txt", "flask\nrequests>=2\n")]))
    assert r.status is Status.FAIL and "flask" in r.evidence[0]


def test_13_no_dependencies_is_not_applicable():
    assert c13.check(repo([("index.html", "<p>hi</p>"), ("package.json", '{"name":"x"}')])).status is Status.NOT_APPLICABLE


def test_13_external_imports_without_any_list_fail_in_repo_unknown_in_paste():
    files = [("scrape.py", "import requests\nfrom bs4 import BeautifulSoup\n")]
    assert c13.check(repo(files)).status is Status.FAIL
    assert c13.check(from_pasted(files)).status is Status.UNKNOWN


# --- 19번 ---

@pytest.mark.parametrize("text", [
    'const OWNER = "kim.minsu@gmail.com";', "문의: 010-2345-6789", "path = '/Users/minsu/Desktop/app/data.csv'",
    r"open('C:\\Users\\minsu\\Documents\\a.txt')",
])
def test_19_personal_info_found_and_masked(text):
    r = c19.check(from_pasted([("a.js", text)]))
    assert r.status is Status.FAIL
    joined = " ".join(r.evidence)
    assert "kim.minsu" not in joined and "2345-6789" not in joined and "minsu/" not in joined


@pytest.mark.parametrize("text", [
    "privacy@example.com", "market@example.com", "noreply@myapp.kr", "no-reply@service.co.kr",
    "firebase-adminsdk-x@vibe-value-fake.iam.gserviceaccount.com", "git@github.com:me/repo.git",
    "logo@2x.png", '"vite": "^7.1.0", "@supabase/supabase-js@2.45.0"', "https://abc123@o12345.ingest.sentry.io/1",
    "postgres://user:pass@db.example.org/x", "010-1234-5678", "010-0000-0000", "/Users/username/project",
    "123@4.5", "12345678901234",
])
def test_19_traps_pass(text):
    assert c19.check(from_pasted([("a.js", text)])).status is Status.PASS, text


def test_19_lockfile_is_not_scanned():
    assert c19.check(from_pasted([("package-lock.json", '{"author":"kim.minsu@gmail.com"}')])).status is Status.PASS


# --- 21번 ---

def test_21_local_absolute_path_fails():
    r = c21.check(from_pasted([("main.py", "df = read_csv('/home/minsu/data/a.csv')")]))
    assert r.status is Status.FAIL and "m***" in r.evidence[0]


def test_21_missing_dependency_list_fails_only_in_repo():
    files = [("main.py", "import os\nimport requests\nfrom flask import Flask\nimport helper\n"), ("helper.py", "x=1")]
    r = c21.check(repo(files))
    assert r.status is Status.FAIL and "requests" in r.evidence[0] and "helper" not in r.evidence[0]
    r = c21.check(from_pasted(files))
    assert r.status is Status.PASS and c21.DEPS_NOT_CHECKED in r.evidence


def test_21_js_builtins_relative_and_with_manifest_pass():
    js = "import fs from 'fs';import x from './x.js';import {a} from 'node:path';const r=require('react');"
    assert c21.external_imports(repo([("a.js", js)])) == ["react"]
    assert c21.check(repo([("a.js", js), ("package.json", PKG)])).status is Status.PASS
    assert c21.check(repo([("a.js", "import x from './x.js'")])).status is Status.PASS


# --- 12번 ---

class FakeRegistry:
    def __init__(self, missing=(), npm_vulns=None, pypi_vulns=None, fail=False):
        self.missing, self.npm_vulns, self.pypi_vulns, self.fail = set(missing), npm_vulns or {}, pypi_vulns or {}, fail
        self.calls = []

    def __call__(self, method, url, body):
        self.calls.append((method, url, body))
        if self.fail:
            raise ConnectionError
        if method == "POST":
            return 200, {n: self.npm_vulns.get(n, []) for n in body}
        name = url.split("/pypi/")[-1].split("/")[0] if "pypi.org" in url else url.split("registry.npmjs.org/")[-1]
        name = name.replace("%2F", "/")
        if name in self.missing:
            return 404, None
        if "pypi.org" in url:
            return 200, {"vulnerabilities": self.pypi_vulns.get(name, [])}
        return 200, {"name": name}


def test_12_clean_passes_with_locked_direct_versions_only():
    reg = FakeRegistry()
    r = c12.check(repo([("package.json", PKG), ("package-lock.json", LOCK)]), http_json=reg)
    assert r.status is Status.PASS
    post = [b for m, _, b in reg.calls if m == "POST"][0]
    assert post == {"@supabase/supabase-js": ["2.45.4"], "vite": ["7.1.2"]}  # 간접 의존성(grpc 등)은 안 봄


def test_12_nonexistent_package_fails():
    pj = json.dumps({"dependencies": {"supabase-auth-helperz-kr": "1.0.0"}})
    r = c12.check(from_pasted([("package.json", pj)]), http_json=FakeRegistry(missing={"supabase-auth-helperz-kr"}))
    assert r.status is Status.FAIL and "없는 이름" in r.evidence[0]


def test_12_known_vulnerabilities_fail():
    pj = json.dumps({"dependencies": {"lodash": "4.17.15"}})
    reg = FakeRegistry(npm_vulns={"lodash": [{"severity": "high", "title": "Command Injection in lodash"}]},
                       pypi_vulns={"requests": [{"id": "PYSEC-2018-28"}]})
    r = c12.check(from_pasted([("package.json", pj), ("requirements.txt", "requests==2.19.0")]), http_json=reg)
    assert r.status is Status.FAIL
    assert any("lodash@4.17.15" in e and "high" in e for e in r.evidence)
    assert any("PYSEC-2018-28" in e for e in r.evidence)


def test_12_range_without_lock_is_noted_and_registry_failure_unknown():
    r = c12.check(from_pasted([("package.json", PKG)]), http_json=FakeRegistry())
    assert r.status is Status.PASS and any("미점검" in e for e in r.evidence)
    assert c12.check(from_pasted([("package.json", PKG)]), http_json=FakeRegistry(fail=True)).status is Status.UNKNOWN


def test_12_non_registry_specs_skipped_and_alias_resolved():
    pj = json.dumps({"dependencies": {"local": "file:../x", "gh": "github:me/x", "u": "user/repo", "al": "npm:react@18.3.1"}})
    pkgs = c12.find_packages(from_pasted([("package.json", pj)]))
    assert [(p.name, p.version) for p in pkgs] == [("react", "18.3.1")]


def test_rule_failure_beats_llm_pass():
    rule = CheckResult(5, Status.FAIL, ["제한 단서 0개"])
    assert code_checks.merge_rule_llm(rule, CheckResult(5, Status.PASS, ["괜찮음"])).status is Status.FAIL
    unsure = CheckResult(5, Status.NOT_CHECKED, ["단서가 있어 정밀에서"])
    assert code_checks.merge_rule_llm(unsure, CheckResult(5, Status.PASS, ["max_tokens 있음"])).status is Status.PASS
    assert code_checks.merge_rule_llm(unsure, CheckResult(5, Status.FAIL, ["제한 부족"])).evidence == ["제한 부족"]
    assert code_checks.merge_rule_llm(unsure, CheckResult(5, Status.NOT_CHECKED, ["유료"])).evidence == ["단서가 있어 정밀에서"]

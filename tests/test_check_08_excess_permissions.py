"""점검 항목 8 (과도한 권한 요청) 테스트."""
import pytest

from scanner.checks import check_08_excess_permissions as c
from scanner.code_input import CodeFile, CodeInput, from_pasted
from scanner.result import Status


# 이 저장소를 ⑤로 점검해도 테스트 예시가 걸리지 않게, 위험 설정 글자는 실행할 때 조립한다 (키 테스트와 같은 방식).
NI, CI, EL, PR = "nodeIntegration" + ":", "contextIsolation" + ":", "elec" + "tron", "privil" + "eged:"


def fix(text):
    return text.replace("NI:", NI).replace("CI:", CI).replace("ELECTRON", EL).replace("PRIV:", PR)


def repo(*files):
    return CodeInput([CodeFile(p, fix(t)) for p, t in files], complete=True)


@pytest.mark.parametrize("path, text, kind", [
    ("main.js", 'const { BrowserWindow } = require("ELECTRON");\nnew BrowserWindow({webPreferences:{NI: true}})', "Electron"),
    ("main.js", 'import { app } from "ELECTRON";\nconst w = { webPreferences: { CI: false } }', "Electron"),
    ("src-tauri/tauri.conf.json", '{"tauri":{"allowlist":{"all": true}}}', "Tauri"),
    ("src-tauri/capabilities/default.json", '{"permissions":[{"identifier":"fs:allow-read","allow":[{"path":"$HOME/**"}]}]}', "Tauri"),
    ("deno.json", '{"tasks":{"start":"deno run -A main.ts"}}', "Deno"),
    ("package.json", '{"scripts":{"dev":"deno run --allow-all server.ts"}}', "Deno"),
    ("docker-compose.yml", "services:\n  app:\n    PRIV: true\n", "Docker"),
    (".github/workflows/ci.yml", "on: push\npermissions: write-all\njobs: {}\n", "GitHub Actions"),
    ("setup.sh", "chmod -R 777 ./data", "파일 권한"),
    ("tool.py", "os.chmod(path, 0o777)", "파일 권한"),
    ("appsscript.json", '{"oauthScopes":["https://www.googleapis.com/auth/drive"]}', "Google 계정"),
    ("auth.js", 'const SCOPES = ["https://mail.google.com/"];', "Google 계정"),
    ("login.js", 'location.href=`https://github.com/login/oauth/authorize?client_id=${id}`;const scope = "repo user";', "GitHub 계정"),
    ("clean.py", "for root, dirs, files in os.walk(Path.home()):\n    pass", "디스크 전체"),
    ("find.py", 'glob.glob("/**/*.pdf", recursive=True)', "디스크 전체"),
    ("scan.js", 'const all = fs.readdirSync("/")', "디스크 전체"),
])
def test_broad_permission_is_fail(path, text, kind):
    r = c.check(repo((path, text)))
    assert r.status is Status.FAIL and kind in r.evidence[0] and r.evidence[0].startswith(path + ":")


@pytest.mark.parametrize("path, text", [
    ("appsscript.json", '{"oauthScopes":["https://www.googleapis.com/auth/drive.file","https://www.googleapis.com/auth/spreadsheets.readonly"]}'),
    ("login.js", 'const scope = "read:user public_repo";'),
    ("kakao.js", 'Kakao.Auth.authorize({ scope: "profile_nickname,account_email" })'),
    ("main.js", "webPreferences: { CI: true, NI: false, preload }"),
    (".github/workflows/ci.yml", "permissions:\n  contents: read\n"),
    ("map.js", "navigator.geolocation.getCurrentPosition(show)"),
    ("cam.js", "await navigator.mediaDevices.getUserMedia({ video: true })"),
])
def test_narrow_declaration_is_pass(path, text):
    r = c.check(repo((path, text)))
    assert r.status is Status.PASS


@pytest.mark.parametrize("path, text", [
    ("app.js", "const $scope = {}; $scope.items = [];"),  # AngularJS 변수는 OAuth 범위가 아님
    ("README.md", "NI: true 는 쓰지 마세요"),  # 설명서
    ("tool.py", '"""예시: chmod 777 이나 os.walk("/") 는 쓰지 않는다"""\nprint(1)'),  # 설명 글
    ("tool.js", "// 주의: NI: true, chmod 777 금지\nrun()"),  # 주석
    ("notes.js", "const help = 'PRIV: true 는 쓰지 마세요'"),  # Docker 설정 파일이 아님
    ("ui.js", "const opts = { NI: true }"),  # electron을 안 불러오는 파일
    ("data.json", '{"pattern": "**", "all": true}'),  # Tauri 설정이 아닌 파일의 "**"·"all"
    ("tool.py", "os.walk(project_dir)"),
    ("tool.py", "os.walk(base)"),
])
def test_no_declaration_is_not_applicable(path, text):
    r = c.check(repo((path, text)))
    assert r.status is Status.NOT_APPLICABLE, r.evidence


def test_public_repo_and_repo_status_are_not_full_repo():
    assert c.check(repo(("a.js", 'const scope = "public_repo repo:status";'))).status is Status.PASS


def test_pasted_without_declaration_is_not_checked_but_findings_still_fail():
    assert c.check(from_pasted([("a.js", "console.log(1)")])).status is Status.NOT_CHECKED
    assert c.check(from_pasted([("main.js", fix('require("ELECTRON");\nconst o = {NI: true}'))])).status is Status.FAIL


def test_evidence_is_capped():
    text = "\n".join("chmod 777 f%d" % i for i in range(20))
    r = c.check(repo(("s.sh", text)))
    assert len(r.evidence) == c.MAX_SHOWN + 1 and "12곳 더" in r.evidence[-1]


@pytest.mark.parametrize("path", ["tests/test_x.py", "test_perm.py", "pkg/perm_test.py", "src/__tests__/a.js", "a.test.ts", "b.spec.js"])
def test_test_files_are_skipped(path):
    assert c.check(repo((path, "chmod 777 data"))).status is Status.NOT_APPLICABLE


def test_tests_word_in_normal_path_is_not_skipped():
    assert c.check(repo(("src/latest/run.sh", "chmod 777 data"))).status is Status.FAIL

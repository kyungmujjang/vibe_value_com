"""점검 항목 20(README·실행 방법)·22(LICENSE) 테스트. ⑤ 저장소 전체에서만, ④ 붙여넣기는 미점검."""
import pytest

from scanner import code_checks
from scanner.checks import check_20_readme as c20
from scanner.checks import check_22_license as c22
from scanner.code_input import CodeFile, CodeInput, from_pasted
from scanner.result import Status


def repo(*files):
    return CodeInput([CodeFile(p, t) for p, t in files], complete=True)


@pytest.mark.parametrize("readme", [
    "# 메모장\n\n## 실행\n```\nnpm install\nnpm run dev\n```",
    "# Bot\n\npip install -r requirements.txt\npython bot.py",
    "# 앱\nVercel에 Root Directory를 apps/01로 두고 배포",
    "# App\n\n## Getting Started\nOpen the page.",
    "# 도구\n\nstreamlit run app.py",
])
def test_20_readme_with_run_hint_passes(readme):
    assert c20.check(repo(("README.md", readme), ("a.js", "x"))).status is Status.PASS


@pytest.mark.parametrize("files, why", [
    ((("a.js", "x"),), "README가 없음"),
    ((("README.md", "# 내 앱\n\n멋진 앱입니다."), ("a.js", "x")), "방법이 없음"),
    ((("docs/README.md", "npm install"), ("a.js", "x")), "하위 폴더에만"),
])
def test_20_fail(files, why):
    r = c20.check(repo(*files))
    assert r.status is Status.FAIL and why in r.evidence[0]


def test_20_readme_name_variants():
    assert c20.check(repo(("readme.txt", "설치: pip install x"),)).status is Status.PASS
    assert c20.check(repo(("README", "npm start"),)).status is Status.PASS
    assert c20.check(repo(("READMEtool.py", "npm start"),)).status is Status.FAIL


def test_20_words_inside_other_words_do_not_count():
    # "runtime"·"setups" 같은 낱말 속 글자는 단서가 아님
    assert c20.check(repo(("README.md", "# 앱\nruntime 버전 메모"),)).status is Status.FAIL


@pytest.mark.parametrize("name", ["LICENSE", "LICENSE.md", "license.txt", "LICENCE", "COPYING", "LICENSE-MIT"])
def test_22_license_file_passes(name):
    assert c22.check(repo((name, "MIT License\n..."), ("a.js", "x"))).status is Status.PASS


def test_22_package_json_field_alone_fails_with_note():
    r = c22.check(repo(("package.json", '{"name":"a","license":"ISC"}'), ("a.js", "x")))
    assert r.status is Status.FAIL and any('"ISC"' in e for e in r.evidence)


def test_22_nested_or_empty_license_fails():
    assert c22.check(repo(("sub/LICENSE", "MIT"),)).status is Status.FAIL
    assert c22.check(repo(("LICENSE", "   \n"),)).status is Status.FAIL


def test_pasted_code_does_not_judge_20_22():
    res = {r.item_id: r for r in code_checks.run(from_pasted([("a.js", "console.log(1)")]))}
    assert res[20].status is Status.NOT_CHECKED and res[22].status is Status.NOT_CHECKED

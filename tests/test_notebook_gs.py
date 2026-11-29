""".ipynb(주피터·코랩 노트북)·.gs(구글 앱스 스크립트) 지원 테스트 (2026-11-26). 가짜 키는 실행 중에 조각을 이어 만든다."""
import io
import json
import zipfile

from scanner import code_checks, quick
from scanner.checks import check_01_api_keys as c01
from scanner.checks import check_21_portability as c21
from scanner.code_input import CodeFile, CodeInput, from_pasted, from_upload, from_zip, notebook_to_code
from scanner.llm.snippets import find_snippets
from scanner.result import Status

KEY = "sk-" + "proj-" + "Vb7Qk2Lm9Zt4Rw8Np3Hs6Jd1Fg5Cx0Ty"


def nb(cells):
    return json.dumps({"cells": cells, "metadata": {}, "nbformat": 4, "nbformat_minor": 5})


def code(src, outputs=()):
    return {"cell_type": "code", "source": src, "outputs": list(outputs), "metadata": {}, "execution_count": 1}


def md(src):
    return {"cell_type": "markdown", "source": src, "metadata": {}}


AI_CELL = ["from openai import OpenAI\n", "client = OpenAI()\n",
           "r = client.chat.completions.create(model='gpt', messages=[{'role': 'user', 'content': q}])\n"]


def test_notebook_becomes_python_with_magics_and_outputs_as_comments():
    text = notebook_to_code(nb([md(["# 제목\n"]), code(["!pip install pandas\n", "import pandas as pd\n"],
                                                       [{"output_type": "stream", "text": ["ok\n"]}])]))
    assert "import pandas as pd" in text and "# !pip install pandas" in text and "# [출력] ok" in text
    assert "# # 제목" in text and "# %% [셀 2: code]" in text


def test_not_json_is_kept_as_is():
    assert notebook_to_code("print(1)") == "print(1)"


def test_key_in_code_cell_and_in_output_are_found():
    in_code = from_pasted([("a.ipynb", nb([code([f"KEY = '{KEY}'\n"])]))])
    in_output = from_pasted([("b.ipynb", nb([code(["print(os.environ['K'])\n"],
                                                [{"output_type": "stream", "text": [KEY + "\n"]}])]))])
    for c in (in_code, in_output):
        r = c01.scan_texts(c.sources())
        assert r.status is Status.FAIL and KEY not in r.evidence[0]


def test_notebook_imports_and_pip_install_count_as_dependency_list():
    with_pip = CodeInput([CodeFile("a.ipynb", notebook_to_code(nb([code(["!pip install pandas\n", "import pandas\n"])])))], True)
    without = CodeInput([CodeFile("a.ipynb", notebook_to_code(nb([code(["import pandas\n"])])))], True)
    assert c21.external_imports(without) == ["pandas"]
    assert c21.check(with_pip).status is Status.PASS
    assert c21.check(without).status is Status.FAIL


def test_free_05_lite_and_llm_snippets_see_notebooks():
    c = CodeInput([CodeFile("chat.ipynb", notebook_to_code(nb([code(AI_CELL)])))], complete=True)
    assert quick._check_05_lite(c).status is Status.FAIL
    assert find_snippets(c, 5)  # 유료 LLM 판정도 노트북 조각을 본다


GS = """function askGpt(q) {
  var key = '%s';
  var res = UrlFetchApp.fetch('https://api.openai.com/v1/chat/completions', {
    method: 'post', headers: {Authorization: 'Bearer ' + key},
    payload: JSON.stringify({model: 'gpt-4o-mini', messages: [{role: 'user', content: q}]})
  });
  return JSON.parse(res.getContentText()).choices[0].message.content;
}
function cleanAll() { DriveApp.getFolderById(ID).setTrashed(true); }
""" % KEY


def test_apps_script_key_ai_cost_and_snippets():
    c = CodeInput([CodeFile("Code.gs", GS), CodeFile("appsscript.json", '{"timeZone":"Asia/Seoul"}')], complete=True)
    assert c01.scan_texts(c.sources()).status is Status.FAIL
    assert quick._check_05_lite(c).status is Status.FAIL  # UrlFetchApp로 OpenAI, 제한 없음
    assert find_snippets(c, 5) and find_snippets(c, 5)[0].path == "Code.gs"


def test_apps_script_with_limits_is_not_a_certain_fail():
    limited = GS.replace("messages:", "max_tokens: 300, messages:")
    c = CodeInput([CodeFile("Code.gs", limited)], complete=True)
    assert quick._check_05_lite(c).status is Status.NOT_CHECKED


def test_upload_single_notebook_and_zip_with_notebook():
    one = from_upload("analysis.ipynb", nb([code(AI_CELL)]).encode())
    assert not one.complete and "chat.completions.create" in one.files[0].text and not one.files[0].text.startswith("{")
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("proj/run.ipynb", nb([code(AI_CELL)]))
        z.writestr("proj/requirements.txt", "openai==1.0.0\n")
    zc = from_zip(b.getvalue())
    assert zc.files[0].text.startswith("# %% [셀 1: code]") or zc.files[1].text.startswith("# %% [셀 1: code]")
    card = quick.quick_code(zc)
    assert [a["id"] for a in card["alarms"]] == [5]  # 5번 비용 장치 없음 → 경보 (2026-11-29)


def test_paid_code_checks_run_on_notebook_without_error():
    res = code_checks.run(from_pasted([("a.ipynb", nb([code(AI_CELL)]))]))
    assert {r.item_id for r in res} >= {1, 2, 3, 4, 8, 13, 19, 21}


def test_apps_script_destructive_calls_are_found_for_paid_llm():
    gs = "function reset() {\n  var sh = SpreadsheetApp.getActiveSheet();\n  sh.clear();\n}\n"
    c = CodeInput([CodeFile("Code.gs", gs)], complete=True)
    assert find_snippets(c, 11)                                  # 유료 LLM 판정 대상
    assert quick._check_11_lite(c).status is Status.NOT_CHECKED   # 무료는 애매 → 정밀 점검으로


def test_apps_script_confirm_dialog_counts_as_confirmation():
    assert quick._CONFIRM_HINT.search("ui.alert('정말?', ui.ButtonSet.YES_NO)")


def test_gs_only_patterns_do_not_touch_js_files():
    js = CodeInput([CodeFile("app.js", "const cache = new Map();\ncache.clear();\nconsole.clear();\n")], complete=True)
    assert not find_snippets(js, 11) and quick._check_11_lite(js).status is Status.PASS

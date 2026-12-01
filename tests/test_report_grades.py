"""유료 정밀 채점 결과 = 무료와 같은 등급 묶음 (2026-12-01 사용자 결정). 인터넷 없이 돈다."""
from scanner import quick, report
from scanner.code_input import from_pasted
from scanner.result import CheckResult as R, Status as S

WEB_OK = {"https": True, "redirect": True, "hsts_age": 31536000, "frame": True, "nosniff": True, "csp": True}


def g(rep, key):
    return next((x for x in rep["grades"] if x["key"] == key), None)


def test_url_paid_groups_and_lists():
    res = [R(1, S.PASS), R(2, S.PASS), R(3, S.PASS), R(17, S.PASS), R(24, S.PASS), R(26, S.PASS), R(14, S.PASS), R(15, S.PASS),
           R(18, S.FAIL, ["이메일 칸이 있는데 처리방침 없음"]), R(23, S.PASS), R(28, S.FAIL, ["버튼 16×16"]),
           R(25, S.FAIL, ["Coming soon"]), R(27, S.PASS), R(29, S.INFO, ["api.openai.com (AI)"]), R(31, S.NOT_APPLICABLE)]
    rep = report.build(res, "url", extras={"web": WEB_OK, "html": "<title>x</title>"})
    assert "scores" not in rep and rep["clear"] and rep["alarms"] == []
    assert g(rep, "web")["grade"] == "S" and g(rep, "exposure")["grade"] == "A"
    assert g(rep, "policy")["grade"] == "F" and g(rep, "policy")["evidence"] == ["이메일 칸이 있는데 처리방침 없음"]
    m = g(rep, "mobile")
    assert m["grade"] == "B" and m["why"] == "버튼 보기 쉬움 빠짐" and m["evidence"] == ["버튼 16×16"]
    assert g(rep, "business") is None  # 결제 없음 → 안 보임
    assert [p["name"] for p in rep["polish"]] == ["미완성 흔적"]  # 24·26은 배포 완성도 묶음에
    assert rep["others"] == [{"id": 27, "name": "요청 폭주", "ok": True, "evidence": []}]
    assert rep["info"][0]["evidence"] == ["api.openai.com (AI)"]
    assert [x["grade"] for x in rep["grades"]][0] == "F"  # 나쁜 것부터
    assert len(rep["items"]) == 31


def test_url_paid_alarms_include_active_items():
    rep = report.build([R(6, S.FAIL, ["memos 표 읽힘"]), R(16, S.FAIL, ["app.js.map 열림"])], "url")
    assert [a["id"] for a in rep["alarms"]] == [6, 16] and not rep["clear"]
    assert rep["alarms"][0]["title"] == "DB가 누구에게나 열려 있음"


def test_policy_hidden_without_inputs_or_policy():
    rep = report.build([R(18, S.NOT_APPLICABLE)], "url", extras={"policy": None})
    assert g(rep, "policy") is None


def test_code_paid_ai_cost_and_packages():
    code = from_pasted([("app.py", "import os, openai\nk = os.environ['K']\n")])
    ok = report.build([R(5, S.PASS), R(12, S.FAIL, ["없는 패키지 foo-zz"]), R(30, S.PASS), R(13, S.PASS), R(21, S.PASS)], "code", code=code)
    assert g(ok, "ai_cost")["grade"] == "A"
    st = g(ok, "stability")
    assert st["grade"] == "B" and "패키지 안전" in st["why"] and st["evidence"] == ["없는 패키지 foo-zz"]
    bad = report.build([R(5, S.FAIL, ["max_tokens 없음"])], "code", code=code)
    assert g(bad, "ai_cost")["grade"] == "F" and bad["alarms"][0]["id"] == 5
    assert report.build([R(5, S.NOT_APPLICABLE)], "code", code=code)["grades"][0]["key"] != "ai_cost"


def test_free_problems_are_found_in_paid_too():
    """무료에서 찾은 경보·F는 유료에서도 반드시 경보·F (같은 규칙의 일부만 씀)."""
    code = from_pasted([("app.py", "import openai\nopenai.api_key='sk-" + "proj-" + "A1b2C3d4" * 6 + "'\nopenai.chat.completions.create(model='x')\n")])
    free = quick.summarize(quick.code_results(code), "quick_code", code=code)
    paid = report.build(quick.code_results(code), "code", code=code)
    assert free["alarms"] and {a["id"] for a in free["alarms"]} <= {a["id"] for a in paid["alarms"]}
    f_free = {x["key"] for x in free["grades"] if x["grade"] == "F"}
    f_paid = {x["key"] for x in paid["grades"] if x["grade"] == "F"}
    assert f_free <= f_paid

"""웹앱 10개 + 코드 사례 7개에서 LLM이 실제로 판정하는 칸(조각이 있는 칸)만 모델별로 N번 반복해 판정·이유·비용을 JSON으로 남긴다. 실제 API를 부른다.

실행: python3 experiments/2026-11-26_llm_judge_fail_cases/repeat.py ../vibe_vuln_apps 3
"""
import csv, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from eval.regress_llm import CountingClient, strip_hints, _TO_GT  # noqa: E402
from scanner.code_input import from_directory  # noqa: E402
from scanner.llm.anthropic_client import AnthropicJudge  # noqa: E402
from scanner.llm.budget import MonthlyBudget  # noqa: E402
from scanner.llm.judge import LLM_ITEMS, LlmContext, judge_item  # noqa: E402
from scanner.llm.snippets import find_snippets  # noqa: E402

apps_root, n = Path(sys.argv[1]), int(sys.argv[2])
gt = {(r["app_id"], int(r["item_id"])): r["expected"]
      for r in csv.DictReader((ROOT / "eval/ground_truth.csv").open(encoding="utf-8"))}
gt |= {(r["case_id"], int(r["item_id"])): r["expected"]
       for r in csv.DictReader((ROOT / "eval/ground_truth_code.csv").open(encoding="utf-8"))}
cells = []
dirs = [(d.name[:2], d) for d in sorted((apps_root / "apps").iterdir())]
dirs += [(d.name[:3], d) for d in sorted((apps_root / "code_cases").iterdir())]
for name, d in dirs:
    code = strip_hints(from_directory(d))
    for item in LLM_ITEMS:
        if any(not s.rule_fail for s in find_snippets(code, item)):
            cells.append((name, item, code))

out = {}
for model in ("claude-sonnet-5-5", "claude-haiku-5-5"):
    client = CountingClient(AnthropicJudge(model=model))
    ctx = LlmContext(client, monthly=MonthlyBudget(ROOT / "eval/.llm_budget_eval.json", limit_usd=1.0))
    runs = []
    for app, item, code in cells:
        for i in range(n):
            r = judge_item(code, item, ctx)
            got = _TO_GT.get(r.status, r.status.value)
            runs.append({"app": app, "item": item, "run": i + 1, "got": got, "expected": gt[(app, item)],
                         "evidence": list(r.evidence)})
            print(model, app, item, i + 1, got, gt[(app, item)])
    out[model] = {"runs": runs, "calls": client.calls, "input_tokens": client.inp,
                  "output_tokens": client.out, "usd": round(client.usd, 5)}
Path(__file__).with_name("results_repeat.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
for m, v in out.items():
    ok = sum(x["got"] == x["expected"] for x in v["runs"])
    print(f"{m}: {ok}/{len(v['runs'])} 일치, 요청 {v['calls']}, 입력 {v['input_tokens']} 출력 {v['output_tokens']}, ${v['usd']}")

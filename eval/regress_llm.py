"""LLM 항목(5·9·11번)을 정답지 소스에 돌려 정답과 비교하고 비용을 적는다. **실제 API를 부른다 (돈이 든다).**

실행: VIBE_ANTHROPIC_API_KEY(또는 ANTHROPIC_API_KEY)가 있는 환경에서
    python3 -m eval.regress_llm [정답지 저장소 경로] [--model claude-haiku-5-5] [--dry-run]
- `--dry-run`: 모델을 부르지 않고 항목별로 보낼 조각 수·글자 수와 예상 요청 수만 보여 준다.
- 대상: `apps/` 웹앱 10개(정답 `ground_truth.csv`) + `code_cases/` 코드 사례(정답 `ground_truth_code.csv`).
- 평가 오염 방지: 정답지 앱 코드의 `[정답지용 구멍 …]` 주석 줄을 지운 사본으로 점검한다 (주석이 정답을 알려 줌, CLAUDE.md).
- 월 예산 파일은 평가용으로 따로 쓴다 (`eval/.llm_budget_eval.json`, 서비스 예산과 섞지 않음).
- 결과(일치 수·탐지·오탐·토큰·비용)를 experiments/에 기록하는 것은 사람이 한다 (실험마다 날짜·변경점·수치·비용).
"""
from __future__ import annotations

import argparse
import csv
import re
import sys
from pathlib import Path

from eval.fake_secrets import fill
from scanner.code_input import CodeFile, CodeInput, from_directory
from scanner.llm.budget import MonthlyBudget, cost_usd
from scanner.llm.judge import LLM_ITEMS, LlmContext, judge_item
from scanner.llm.snippets import find_snippets
from scanner.result import Status

_HINT = re.compile(r"^.*\[정답지용 구멍[^\]]*\].*$\n?", re.MULTILINE)
_TO_GT = {Status.PASS: "pass", Status.FAIL: "fail", Status.NOT_APPLICABLE: "na"}


def strip_hints(code: CodeInput) -> CodeInput:
    return CodeInput([CodeFile(f.path, _HINT.sub("", f.text)) for f in code.files], code.complete, code.skipped)


class CountingClient:
    def __init__(self, inner):
        self.inner, self.calls, self.inp, self.out, self.usd = inner, 0, 0, 0, 0.0

    def complete(self, system, user, schema):
        r = self.inner.complete(system, user, schema)
        self.calls += 1
        self.inp += r.input_tokens
        self.out += r.output_tokens
        self.usd += cost_usd(r.model, r.input_tokens, r.output_tokens)
        return r


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("root", nargs="?", default=str(Path(__file__).resolve().parents[2] / "vibe_vuln_apps"))
    ap.add_argument("--model")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    root = Path(a.root)
    gt = {(r["app_id"], int(r["item_id"])): r["expected"]
          for r in csv.DictReader(Path(__file__).with_name("ground_truth.csv").open(encoding="utf-8"))}
    gt |= {(r["case_id"], int(r["item_id"])): r["expected"]
           for r in csv.DictReader(Path(__file__).with_name("ground_truth_code.csv").open(encoding="utf-8"))}
    targets = [(d.name[:2], strip_hints(from_directory(d))) for d in sorted((root / "apps").iterdir())]
    targets += [(d.name[:3], fill(strip_hints(from_directory(d)))) for d in sorted((root / "code_cases").iterdir())]

    if a.dry_run:
        calls = 0
        for app, code in targets:
            for item in LLM_ITEMS:
                sns = find_snippets(code, item)
                ask = [s for s in sns if not s.rule_fail]
                calls += bool(ask)
                print(f"대상 {app} 항목 {item:>2}: 조각 {len(sns)}개 (규칙 실패 {len(sns) - len(ask)}), "
                      f"보낼 글자 {sum(len(s.text) for s in ask)}")
        print(f"예상 요청 {calls}번")
        return 0

    from scanner.llm.anthropic_client import AnthropicJudge, MissingKey

    try:
        judge = AnthropicJudge(model=a.model)
    except MissingKey as e:
        print(f"키 없음: {e}. 모델을 부르지 않고 끝냅니다 (가짜 결과를 만들지 않음).")
        return 2
    print(f"모델 {judge.model}, 주소 {judge.client.base_url}")
    client = CountingClient(judge)
    ctx = LlmContext(client, monthly=MonthlyBudget(Path(__file__).with_name(".llm_budget_eval.json"), limit_usd=1.0))
    mism = hit = fail_total = fp = 0
    for app, code in targets:
        for item in LLM_ITEMS:
            r = judge_item(code, item, ctx)
            got, exp = _TO_GT.get(r.status, r.status.value), gt[(app, item)]
            mism += got != exp
            fail_total += exp == "fail"
            hit += exp == "fail" and got == "fail"
            fp += exp != "fail" and got == "fail"
            print(f"{'OK' if got == exp else 'XX'} 대상 {app} 항목 {item:>2}: 스캐너 {got} / 정답 {exp}")
            if got != exp:
                for e in r.evidence:
                    print(f"      {e}")
    print(f"모델 {client.inner.model}: 요청 {client.calls}번, 입력 {client.inp} / 출력 {client.out} 토큰, 약 ${client.usd:.4f}")
    print(f"불일치 {mism}건, 탐지 {hit}/{fail_total}, 오탐 {fp}건")
    return 1 if mism else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

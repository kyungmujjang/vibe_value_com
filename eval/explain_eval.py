"""LLM 맞춤 설명·수정 프롬프트 평가. **실제 API를 부른다 (Sonnet, 1회 약 $0.05).**

실행: python3 -m eval.explain_eval [정답지 저장소 경로] [--model …] [--runs 2] [--out 결과.json]
- 대상: 정답이 5·9·11번 실패인 칸 (웹앱 03-11, 사례 c05-5·c06-9·c08-5·c09-5·c09-11). 힌트 주석 지운 사본, 가짜 키 채움.
- 순서: 실제 판정(`judge_item`)으로 실패 결과를 만든 뒤 → 맞춤판(`tailor_item`)을 runs번.
- 자동 검사 (맞춤판마다):
  ① valid: 검사(보증 표현·코드 블록·길이·키 모양) 통과 — 아니면 기본판으로 대체된 것
  ② names_code: 그 파일에 실제로 있는 함수·변수 이름을 하나 이상 씀 (기본판과의 차이 = 맞춤의 근거)
  ③ names_file: 수정 지시에 파일 이름을 씀
  ④ fix_concept: 항목에 맞는 고칠 방향 단어가 있음 (5: 토큰·길이·횟수 제한 / 9: 자리표시·매개변수 / 11: 확인·되돌리기)
  ⑤ no_made_up: 지시문에 백틱·괄호로 적은 이름이 코드에 없는 것(지어낸 함수)이 없음 — 새로 만들라는 이름은 걸릴 수 있어 참고값
- 사람 검토용으로 글 전체를 결과 파일에 남긴다 (experiments/에 옮겨 적는 것은 사람이).
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from eval.fake_secrets import fill
from eval.regress_llm import CountingClient, strip_hints
from scanner.code_input import from_directory
from scanner.llm.budget import MonthlyBudget
from scanner.llm.explain import pick_snippets, tailor_item
from scanner.llm.judge import LlmContext, judge_item
from scanner.result import Status

TARGETS = [("apps", "03", 11), ("code_cases", "c05", 5), ("code_cases", "c06", 9), ("code_cases", "c08", 5),
           ("code_cases", "c09", 5), ("code_cases", "c09", 11)]
CONCEPT = {
    5: re.compile(r"max_tokens|max_output_tokens|maxOutputTokens|토큰|글자 수|길이|횟수|간격|상한|제한"),
    9: re.compile(r"자리표시|매개변수|바인딩|파라미터|placeholder|\?\s*자리|인자 목록|execFile|spawn"),
    11: re.compile(r"확인|confirm|y/n|되돌|백업|휴지통|ui\.alert|YES_NO"),
}
_IDENT = re.compile(r"\b(?:def|function|class|const|let|var)\s+([A-Za-z_]\w{2,})|\b([A-Za-z_]\w{2,})\s*=\s*(?:async\s*)?(?:\(|function)")
_QUOTED = re.compile(r"[`'\"]([A-Za-z_][\w.]{2,})(?:\(\))?[`'\"]|\b([A-Za-z_]\w{2,})\(\)")


def identifiers(text: str) -> set[str]:
    return {a or b for a, b in _IDENT.findall(text)}


def check(t: dict | None, code_text: str, files: list[str], item: int) -> dict:
    if not t:
        return {"valid": False}
    both = t["why"] + " " + t["prompt"]
    names = identifiers(code_text)
    quoted = {a or b for a, b in _QUOTED.findall(t["prompt"])}
    made_up = sorted(q for q in quoted if q.split(".")[-1] not in code_text and q not in files)
    return {
        "valid": True,
        "names_code": sorted(n for n in names if re.search(rf"\b{re.escape(n)}\b", both)),
        "names_file": any(f.rsplit("/", 1)[-1] in t["prompt"] for f in files),
        "fix_concept": bool(CONCEPT[item].search(t["prompt"])),
        "made_up": made_up,
    }


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("root", nargs="?", default=str(Path(__file__).resolve().parents[2] / "vibe_vuln_apps"))
    ap.add_argument("--model")
    ap.add_argument("--runs", type=int, default=2)
    ap.add_argument("--out")
    a = ap.parse_args(argv)
    from scanner.llm.anthropic_client import AnthropicJudge, MissingKey

    try:
        judge = AnthropicJudge(model=a.model)
    except MissingKey as e:
        print(f"키 없음: {e}. 모델을 부르지 않고 끝냅니다.")
        return 2
    client = CountingClient(judge)
    root = Path(a.root)
    rows = []
    for folder, prefix, item in TARGETS:
        d = next(p for p in sorted((root / folder).iterdir()) if p.name.startswith(prefix))
        code = fill(strip_hints(from_directory(d)))
        ctx = LlmContext(client, monthly=MonthlyBudget(Path(__file__).with_name(".llm_budget_eval.json"), limit_usd=1.0))
        verdict = judge_item(code, item, ctx)
        row = {"target": f"{prefix}-{item}", "judge": verdict.status.value, "evidence": verdict.evidence, "runs": []}
        if verdict.status is Status.FAIL:
            sn = pick_snippets(code, verdict)
            files = sorted({s.path for s in sn})
            code_text = "\n".join(f.text for f in code.files if f.path in files)
            for _ in range(a.runs):
                ctx = LlmContext(client, monthly=ctx.monthly)
                t = tailor_item(code, verdict, ctx)
                row["runs"].append({"text": t, "check": check(t, code_text, files, item)})
        rows.append(row)
        marks = " | ".join(
            "기본판 대체" if not r["check"]["valid"] else
            f"이름 {len(r['check']['names_code'])}개 파일 {'O' if r['check']['names_file'] else 'X'} "
            f"방향 {'O' if r['check']['fix_concept'] else 'X'} 지어낸 {r['check']['made_up'] or '-'}"
            for r in row["runs"])
        print(f"{row['target']:>7}: 판정 {row['judge']} | {marks}", flush=True)
    runs = [r for row in rows for r in row["runs"]]
    ok = [r for r in runs if r["check"]["valid"]]
    summary = {
        "targets": len(rows), "judged_fail": sum(row["judge"] == "실패" for row in rows), "outputs": len(runs),
        "valid": len(ok),
        "names_code": sum(bool(r["check"]["names_code"]) for r in ok),
        "names_file": sum(r["check"]["names_file"] for r in ok),
        "fix_concept": sum(r["check"]["fix_concept"] for r in ok),
        "made_up_any": sum(bool(r["check"]["made_up"]) for r in ok),
        "llm": {"model": judge.model, "calls": client.calls, "input_tokens": client.inp, "output_tokens": client.out,
                "usd": round(client.usd, 4)},
    }
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    if a.out:
        Path(a.out).write_text(json.dumps({"summary": summary, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

"""5단계: 규칙만(무료 수준) vs 규칙+LLM(유료 정밀) 비교. **실제 API를 부른다 (Sonnet, 1회 약 $0.05).**

실행: python3 -m eval.compare_llm [정답지 저장소 경로] [--model …] [--out 결과.json]
- 대상: 웹앱 10개(`apps/`) + 코드 사례 7개(`code_cases/`)를 ⑤ 저장소 전체처럼 (`complete=True`). 정답지 힌트 주석은 지운 사본.
  웹앱은 모노레포라 앱 폴더에 README가 없으면 20번만 저장소 맨 위 README로 판정 (`eval.regress_code`와 같음).
- 같은 입력에 `code_checks.run(paid=False)`와 `run(paid=True, llm=…)` (결과 파일 키는 예전 이름 rule·member 그대로)를 돌려 비교:
  ① 점검한 코드 항목 수 ② 정답 대비 탐지·오탐 ③ 점수(혼자 쓰기 안전도·공유 보안, 2026-11-26 재정의 — 그 전 결과 파일은 공유·혼자)와 "정답으로 계산한 코드 항목 점수"와의 차이.
- 정답: 웹앱 `ground_truth.csv`, 사례 `ground_truth_code.csv`. 코드 항목만 본다 (주소 항목은 이 입력으로 못 봄).
- 4번(git 기록)은 구현 전이라 두 등급 모두 미점검 → 비교에서 빠진다.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

from eval.regress_llm import CountingClient, strip_hints
from eval.fake_secrets import fill
from scanner import code_checks
from scanner.checks import check_20_readme
from scanner.code_input import CodeFile, CodeInput, from_directory
from scanner.llm.budget import MonthlyBudget
from scanner.llm.judge import LlmContext
from scanner.result import CheckResult, Status
from scanner.scoring import share_security_score, solo_score

CODE_ITEMS = (1, 2, 3, 5, 8, 9, 11, 12, 13, 19, 20, 21, 22, 30)
_GT = {"pass": Status.PASS, "fail": Status.FAIL, "na": Status.NOT_APPLICABLE}


def _gt() -> dict[tuple[str, int], str]:
    here = Path(__file__).parent
    out = {(r["app_id"], int(r["item_id"])): r["expected"] for r in csv.DictReader((here / "ground_truth.csv").open(encoding="utf-8"))}
    out |= {(r["case_id"], int(r["item_id"])): r["expected"]
            for r in csv.DictReader((here / "ground_truth_code.csv").open(encoding="utf-8"))}
    return out


def targets(root: Path) -> list[tuple[str, CodeInput, CodeInput | None]]:
    """(이름, 입력, 20번용 루트 README를 붙인 입력 또는 None)."""
    out = []
    readme = root / "README.md"
    for d in sorted((root / "apps").iterdir()):
        code = strip_hints(from_directory(d))
        alt = None
        if check_20_readme.find_readme(code) is None and readme.is_file():
            alt = CodeInput(code.files + [CodeFile("README.md", readme.read_text(encoding="utf-8"))], code.complete, code.skipped)
        out.append((d.name[:2], code, alt))
    for d in sorted((root / "code_cases").iterdir()):
        out.append((d.name[:3], fill(strip_hints(from_directory(d))), None))
    return out


def run(code: CodeInput, alt: CodeInput | None, **kw) -> list[CheckResult]:
    res = code_checks.run(code, **kw)
    if alt is not None:
        res = [check_20_readme.check(alt) if r.item_id == 20 else r for r in res]
    return res


def tally(name: str, res: list[CheckResult], gt: dict) -> dict:
    st = {r.item_id: r.status for r in res if r.item_id in CODE_ITEMS}
    judged = [i for i, s in st.items() if s in (Status.PASS, Status.FAIL, Status.NOT_APPLICABLE)]
    exp = {i: gt.get((name, i)) for i in CODE_ITEMS}
    return {
        "judged": len(judged),
        "hit": [i for i in CODE_ITEMS if exp[i] == "fail" and st.get(i) is Status.FAIL],
        "miss": [i for i in CODE_ITEMS if exp[i] == "fail" and st.get(i) is not Status.FAIL],
        "fp": [i for i in CODE_ITEMS if exp[i] in ("pass", "na") and st.get(i) is Status.FAIL],
        "unknown": [i for i, s in st.items() if s is Status.UNKNOWN],
        "solo": solo_score(res).value, "share_security": share_security_score(res).value,
        "solo_checked": solo_score(res).checked, "share_security_checked": share_security_score(res).checked,
    }


def truth_score(name: str, gt: dict) -> tuple[float | None, float | None]:
    """정답으로 계산한 코드 항목 점수 (두 등급이 가까워져야 할 기준). 4번은 구현 전이라 뺀다."""
    res = [CheckResult(i, _GT[gt[(name, i)]], []) for i in CODE_ITEMS if gt.get((name, i)) in _GT]
    return solo_score(res).value, share_security_score(res).value


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("root", nargs="?", default=str(Path(__file__).resolve().parents[2] / "vibe_vuln_apps"))
    ap.add_argument("--model")
    ap.add_argument("--out")
    a = ap.parse_args(argv)
    from scanner.llm.anthropic_client import AnthropicJudge, MissingKey

    try:
        judge = AnthropicJudge(model=a.model)
    except MissingKey as e:
        print(f"키 없음: {e}. 모델을 부르지 않고 끝냅니다.")
        return 2
    client = CountingClient(judge)
    gt = _gt()
    rows = {}
    for name, code, alt in targets(Path(a.root)):
        ctx = LlmContext(client, monthly=MonthlyBudget(Path(__file__).with_name(".llm_budget_eval.json"), limit_usd=1.0))
        rule = tally(name, run(code, alt), gt)
        member = tally(name, run(code, alt, paid=True, llm=ctx), gt)
        ts, tl = truth_score(name, gt)
        rows[name] = {"rule": rule, "member": member, "truth_solo": ts, "truth_share_security": tl}
        f = lambda v: "  -  " if v is None else f"{v:+5.0f}"  # noqa: E731
        print(f"{name:>3}: 판정 {rule['judged']:>2}→{member['judged']:>2}개 | 탐지 {len(rule['hit'])}→{len(member['hit'])} "
              f"(정답 실패 {len(member['hit']) + len(member['miss'])}) 오탐 {len(rule['fp'])}→{len(member['fp'])} | "
              f"혼자 {f(rule['solo'])}→{f(member['solo'])} (정답 {f(ts)}) 공유 보안 {f(rule['share_security'])}→{f(member['share_security'])} (정답 {f(tl)})",
              flush=True)

    def tot(mode, key):
        return sum(len(r[mode][key]) for r in rows.values())

    def err(mode, key, tkey):
        vals = [abs(r[mode][key] - r[tkey]) for r in rows.values() if r[mode][key] is not None and r[tkey] is not None]
        return round(sum(vals) / len(vals), 1) if vals else None

    fails = tot("member", "hit") + tot("member", "miss")
    summary = {
        "targets": len(rows),
        "judged": {m: sum(r[m]["judged"] for r in rows.values()) for m in ("rule", "member")},
        "possible": len(rows) * len(CODE_ITEMS),
        "detected": {m: tot(m, "hit") for m in ("rule", "member")}, "true_fails": fails,
        "false_pos": {m: tot(m, "fp") for m in ("rule", "member")},
        "mean_abs_err_solo": {m: err(m, "solo", "truth_solo") for m in ("rule", "member")},
        "mean_abs_err_share_security": {m: err(m, "share_security", "truth_share_security") for m in ("rule", "member")},
        "llm": {"model": judge.model, "calls": client.calls, "input_tokens": client.inp, "output_tokens": client.out,
                "usd": round(client.usd, 4)},
    }
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    if a.out:
        Path(a.out).write_text(json.dumps({"summary": summary, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

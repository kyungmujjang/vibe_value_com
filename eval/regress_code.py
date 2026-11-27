"""코드 항목을 정답지 소스 폴더에 돌려 정답과 비교한다.

실행: python3 -m eval.regress_code [정답지 저장소 경로, 기본 ../vibe_vuln_apps]
- `apps/NN-*` (웹앱 10개): 12·13·19·21번을 `ground_truth.csv`와 비교. 1~3번은 정답이 배포본(주소) 기준이라 비교하지 않는다.
- `code_cases/cNN-*` (코드 전용 사례, 배포 안 함): 1~3·12·13·19·21번을 `ground_truth_code.csv`와 비교.
  같은 파일의 5·9·11번(LLM 항목) 정답은 `eval.regress_llm`에서만 쓴다 (여기서는 AI 없이 돌려 미점검).
- 폴더 하나를 저장소 전체(⑤)처럼 본다 (`complete=True`).
  웹앱은 한 저장소(모노레포)의 하위 폴더라서, 앱 폴더에 README가 없으면 **20번만** 저장소 맨 위 README.md를 같이 넣어 판정한다
  (정답 `ground_truth.csv` 20번이 "저장소 README에 설명·배포 설정 있음"으로 적혀 있음). LICENSE는 저장소 맨 위에도 없어 넣을 것이 없다. 정답은 ⑤ 기준이다 (④ 붙여넣기면 13번 등이 확인 불가로 바뀐다).
- 12번은 npm 저장소·PyPI에 조회한다 (네트워크 필요).
- 탐지율은 정답이 fail인 칸 기준, 오탐은 정답이 pass·na인데 fail로 낸 칸 기준으로 센다.
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

from eval.fake_secrets import fill
from scanner import code_checks
from scanner.checks import check_20_readme
from scanner.checks.check_20_readme import find_readme
from scanner.code_input import CodeFile, CodeInput, from_directory
from scanner.result import Status

APP_ITEMS = {8, 12, 13, 19, 20, 21, 22, 30, 31}
LLM_ITEMS = {5, 9, 11}
_TO_GT = {Status.PASS: "pass", Status.FAIL: "fail", Status.NOT_APPLICABLE: "na"}


def _load(name: str, key: str) -> dict[tuple[str, int], str]:
    path = Path(__file__).with_name(name)
    return {(r[key], int(r["item_id"])): r["expected"] for r in csv.DictReader(path.open(encoding="utf-8"))}


def main(argv: list[str]) -> int:
    root = Path(argv[0]) if argv else Path(__file__).resolve().parents[2] / "vibe_vuln_apps"
    gt_apps, gt_cases = _load("ground_truth.csv", "app_id"), _load("ground_truth_code.csv", "case_id")
    rows = []  # (대상, 항목, 스캐너, 정답)
    for app_dir in sorted((root / "apps").iterdir()):
        code = from_directory(app_dir)
        results = code_checks.run(code)
        if find_readme(code) is None and (root / "README.md").is_file():
            # 루트 README는 20번에만 (다른 항목에 넣으면 README의 사례 설명 글자를 19·21번이 문제로 잡음)
            with_root = CodeInput(code.files + [CodeFile("README.md", (root / "README.md").read_text(encoding="utf-8"))],
                                  code.complete, code.skipped)
            results = [check_20_readme.check(with_root) if r.item_id == 20 else r for r in results]
        for r in results:
            if r.item_id in APP_ITEMS:
                rows.append((f"앱 {app_dir.name[:2]}", r, gt_apps[(app_dir.name[:2], r.item_id)]))
    for case_dir in sorted((root / "code_cases").iterdir()):
        cid = case_dir.name[:3]
        for r in code_checks.run(fill(from_directory(case_dir))):  # 자리표시 → 가짜 비밀값 (eval/fake_secrets.py)
            if (cid, r.item_id) in gt_cases and r.item_id not in LLM_ITEMS:
                rows.append((f"사례 {cid}", r, gt_cases[(cid, r.item_id)]))

    mismatches = hit = fail_total = false_pos = 0
    for who, r, expected in rows:
        got = _TO_GT.get(r.status, r.status.value)
        ok = got == expected
        mismatches += not ok
        fail_total += expected == "fail"
        hit += expected == "fail" and got == "fail"
        false_pos += expected != "fail" and got == "fail"
        print(f"{'OK' if ok else 'XX'} {who} 항목 {r.item_id:>2}: 스캐너 {got} / 정답 {expected}")
        if not ok:
            for e in r.evidence:
                print(f"      {e}")
    print(f"칸 {len(rows)}개, 불일치 {mismatches}건, 탐지 {hit}/{fail_total}, 오탐 {false_pos}건")
    return 1 if mismatches else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

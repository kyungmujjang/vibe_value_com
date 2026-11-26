"""코드 항목(12·13·19·21번)을 정답지 앱 소스 폴더에 돌려 `ground_truth.csv`와 비교한다.

실행: python3 -m eval.regress_code [정답지 저장소 경로, 기본 ../vibe_vuln_apps] [앱번호 ...]
- 앱 폴더 하나를 저장소 전체(⑤)처럼 본다 (`complete=True`).
- 12번은 npm 저장소·PyPI에 조회한다 (네트워크 필요).
- 1~3번은 정답이 배포본(주소) 기준이라 여기서 비교하지 않는다.
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

from scanner.checks import check_12_packages, check_13_lockfile, check_19_personal_info_in_code, check_21_portability
from scanner.code_input import from_directory
from scanner.result import Status

CODE_CHECKS = [check_12_packages, check_13_lockfile, check_19_personal_info_in_code, check_21_portability]
_TO_GT = {Status.PASS: "pass", Status.FAIL: "fail", Status.NOT_APPLICABLE: "na"}


def main(argv: list[str]) -> int:
    root = Path(argv[0]) if argv and not argv[0].isdigit() else Path(__file__).resolve().parents[2] / "vibe_vuln_apps"
    only = [a for a in argv if a.isdigit()]
    gt = {(r["app_id"], int(r["item_id"])): r["expected"]
          for r in csv.DictReader(Path(__file__).with_name("ground_truth.csv").open(encoding="utf-8"))}
    mismatches = 0
    for app_dir in sorted((root / "apps").iterdir()):
        app = app_dir.name[:2]
        if only and app not in only:
            continue
        code = from_directory(app_dir)
        for mod in CODE_CHECKS:
            r = mod.check(code)
            got = _TO_GT.get(r.status, r.status.value)
            ok = got == gt[(app, mod.ITEM_ID)]
            mismatches += not ok
            print(f"{'OK' if ok else 'XX'} 앱 {app} 항목 {mod.ITEM_ID}: 스캐너 {got} / 정답 {gt[(app, mod.ITEM_ID)]}")
            for e in r.evidence:
                print(f"      {e}")
    print(f"불일치 {mismatches}건")
    return 1 if mismatches else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

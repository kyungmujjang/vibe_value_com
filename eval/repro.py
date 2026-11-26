"""5단계 재현성: 정답지 배포본을 같은 조건으로 N번 점검해 점수 차이를 잰다. (통과 조건: 5회 점수 차이 3점 이내, CLAUDE.md)

실행 (저장소 최상위에서, 배포 주소가 네트워크 허용 목록에 있어야 함, 앱 하나에 1회 약 1분):
    PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 -m eval.repro [--runs 5] [--out 결과.json] [앱번호 ...]

- 서비스와 같은 흐름(`scanner.url_scan.scan_url`)에 운영자 증표(`operator_proof`)를 넣어 능동 점검까지 돈다 → 점검 범위가 가장 넓은 조건.
- 회마다 항목별 상태와 점수 3개(혼자 쓰기 안전도·공유 보안·완성도, 2026-11-26 재정의. 그 전 결과 파일은 공유·혼자)를 남기고, 앱마다 점수 최대-최소와 상태가 바뀐 항목을 요약한다.
- LLM은 쓰지 않는다 (주소 점검은 규칙만). 7호 챗봇은 키가 지워져 있어 질문 3개가 500으로 끝난다 (상대 비용 0).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from eval.regress import APPS
from scanner.ownership import operator_proof
from scanner.scoring import quality_score, share_security_score, solo_score
from scanner.url_scan import scan_url

LIMIT = 3.0
SCORES = ("solo", "share_security", "quality")


def one_run(url: str) -> dict:
    t = time.time()
    results = scan_url(url, proof=operator_proof(url))
    solo, share, qual = solo_score(results), share_security_score(results), quality_score(results)
    return {
        "seconds": round(time.time() - t, 1),
        "solo": solo.value, "share_security": share.value, "quality": qual.value,
        "solo_checked": solo.checked, "share_security_checked": share.checked, "quality_checked": qual.checked,
        "status": {str(r.item_id): r.status.value for r in results},
        "evidence": {str(r.item_id): r.evidence[:3] for r in results},
    }


def summarize(runs: list[dict]) -> dict:
    def spread(key: str):
        vals = [r[key] for r in runs if r[key] is not None]
        return round(max(vals) - min(vals), 2) if vals else None

    items = sorted({k for r in runs for k in r["status"]}, key=int)
    flipped = {k: [r["status"].get(k) for r in runs] for k in items if len({r["status"].get(k) for r in runs}) > 1}
    return {
        **{k: [None if r[k] is None else round(r[k], 2) for r in runs] for k in SCORES},
        **{f"{k}_spread": spread(k) for k in SCORES},
        "flipped_items": flipped,
        "seconds": [r["seconds"] for r in runs],
    }


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("apps", nargs="*")
    ap.add_argument("--runs", type=int, default=5)
    ap.add_argument("--out")
    a = ap.parse_args(argv)
    out: dict = {}
    bad = 0
    for app in a.apps or list(APPS):
        runs = []
        for i in range(a.runs):
            runs.append(one_run(APPS[app]))
            print(f"앱 {app} {i + 1}/{a.runs}: " + " ".join(f"{k} {runs[-1][k]}" for k in SCORES) + f" ({runs[-1]['seconds']}초)", flush=True)
        s = summarize(runs)
        ok = all(s[f"{k}_spread"] is None or s[f"{k}_spread"] <= LIMIT for k in SCORES)
        bad += not ok
        print(f"{'OK' if ok else 'XX'} 앱 {app}: 점수 차이 " + ", ".join(f"{k} {s[k + '_spread']}" for k in SCORES) + ", "
              f"상태가 바뀐 항목 {list(s['flipped_items']) or '없음'}", flush=True)
        out[app] = {"summary": s, "runs": runs}
        if a.out:
            Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"통과 조건(차이 {LIMIT}점 이내) 미달 앱 {bad}개")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

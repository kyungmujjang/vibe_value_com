"""실제 사이트에 무료(`quick.quick_url`)·유료 정밀(`url_scan` + `report.build`, 브라우저 포함)을 돌려 비교 (2026-12-01).

실행: python3 -m eval.paid_real [--runs 2] [--jobs 3] [--out experiments/…] 주소…
- 비교: ① 무료 경보 ⊆ 유료 경보, 무료 F 묶음 ⊆ 유료 F ("무료에서 찾은 문제는 유료에서도 찾음")
        ② 같은 이름 묶음의 등급이 무료·유료 같은지 (다르면 이유를 손으로 확인)  ③ 같은 사이트 여러 번 → 유료 결과 흔들림
- 소유 인증 증표 없이 돌림 → 능동 점검(6·10·16, 17 세부)은 미점검. 요청은 첫 화면·공개 경로 읽기만.
- 결과 JSON은 사이트별로 out 폴더에 (근거 글자 포함, 키 값은 이미 가려져 있음).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit


def sig(rep: dict) -> dict:
    return {"alarms": sorted(a["id"] for a in rep.get("alarms", [])),
            "grades": {g["key"]: g["grade"] for g in rep.get("grades", [])},
            "bad": sorted(x["name"] for x in rep.get("others", []) + rep.get("polish", []) if not x["ok"])}


def one(url: str) -> dict:
    from scanner import quick, report
    from scanner.url_scan import scan_url
    t = time.monotonic()
    free = quick.quick_url(url)
    tf = time.monotonic() - t
    extras: dict = {}
    t = time.monotonic()
    res = scan_url(url, extras=extras)
    paid = report.build(res, "url", extras=extras)
    return {"url": url, "free": free, "paid": paid, "sec_free": round(tf, 1), "sec_paid": round(time.monotonic() - t, 1)}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("urls", nargs="+")
    ap.add_argument("--runs", type=int, default=1)
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--out", default="experiments/2026-12-01_real_sites_paid")
    a = ap.parse_args(argv)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    runs: dict[str, list[dict]] = {u: [] for u in a.urls}
    with ProcessPoolExecutor(a.jobs) as ex:
        for _ in range(a.runs):
            for r in ex.map(one, a.urls):
                runs[r["url"]].append(r)
                print(f"끝 {r['url']} 무료 {r['sec_free']}초 유료 {r['sec_paid']}초", flush=True)
    rows, miss, diff, shaky = [], 0, 0, 0
    for u, rs in runs.items():
        host = urlsplit(u).hostname
        (out / f"{host}.json").write_text(json.dumps(rs[0], ensure_ascii=False, indent=1))
        f, p = sig(rs[0]["free"]), sig(rs[0]["paid"])
        ok_sub = set(f["alarms"]) <= set(p["alarms"]) and {k for k, v in f["grades"].items() if v == "F"} <= {k for k, v in p["grades"].items() if v == "F"}
        same = {k: (f["grades"][k], p["grades"].get(k)) for k in f["grades"] if f["grades"][k] != p["grades"].get(k)}
        stable = all(sig(r["paid"]) == p for r in rs[1:])
        miss += not ok_sub; diff += bool(same); shaky += not stable
        rows.append({"site": host, "free": f, "paid": p, "free_in_paid": ok_sub, "grade_diff": same, "stable": stable,
                     "sec_paid": rs[0]["sec_paid"]})
        print(f"{host:38} 유료 {p['grades']} 경보 {p['alarms']} 안됨 {p['bad']}"
              f"{'' if ok_sub else ' [무료⊄유료]'}{' [등급 다름 ' + str(same) + ']' if same else ''}{'' if stable else ' [흔들림]'}")
    (out / "summary.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
    print(f"사이트 {len(rows)}곳 × {a.runs}회 · 무료⊄유료 {miss} · 등급 다름 {diff} · 흔들림 {shaky}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

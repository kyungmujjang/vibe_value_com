"""웹 기본 보안 칸을 Mozilla Observatory(공개 점검기)와 대조 (2026-11-30, 등급 신뢰도 ③).
칸별 일치율: HSTS 6개월+, 끼워 넣기 방지, nosniff, http→https 넘김, CSP 있음.
실행: python3 experiments/2026-11-30_real_sites_batch3/observatory_compare.py  (결과 observatory_compare.json)"""
import json, sys, time
from pathlib import Path
import requests
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from scanner import grades
from scanner.http import default_request

HOSTS = ["codinggunghap.com", "bloomiworld.net", "rogue-survivor.netlify.app", "plainfeed.app", "hanpanthe.com",
         "narisecurity.blackmallangcow.com", "eoltype.vercel.app", "ridm.ai", "jaram.ai", "liferedux.ai", "enghelper.com",
         "atelierlaunch.kr", "vibecode.kr", "card-for-me.sam030216.workers.dev", "vibe-value-com.vercel.app", "m.naver.com"]
API = "https://observatory-api.mdn.mozilla.net/api/v2"


def observatory(host):
    requests.post(f"{API}/scan", params={"host": host}, timeout=60)
    for _ in range(10):
        d = requests.get(f"{API}/analyze", params={"host": host}, timeout=60).json()
        if d.get("tests"):
            return d
        time.sleep(3)
    return d


def mozilla_cells(d):
    t = {k: v.get("result", "") for k, v in d["tests"].items()}
    return {
        "HSTS 6개월+": "at-least-six-months" in t["strict-transport-security"] or "preloaded" in t["strict-transport-security"],
        "끼워 넣기 방지": t["x-frame-options"] in ("x-frame-options-sameorigin-or-deny", "x-frame-options-implemented-via-csp"),
        "nosniff": t["x-content-type-options"] == "x-content-type-options-nosniff",
        "http 넘김": t["redirection"] in ("redirection-to-https", "redirection-not-needed-no-http", "redirection-all-redirects-preloaded"),
        # Mozilla는 CSP가 있어도 스크립트를 막지 못하면(unsafe-inline 등) 통과로 안 봄 → pass 값으로 비교 (우리 칸 = script·default-src 있음)
        "CSP 있음": bool(d["tests"]["content-security-policy"].get("pass")),
    }, t


rows = []
for h in HOSTS:
    f = grades.web_facts(f"https://{h}/", lambda u: default_request(u, timeout=15))
    g = grades.web_basic(f)
    pre = bool(f.get("preloaded"))  # 브라우저 HSTS 미리 등록 도메인 → 두 칸 채운 것으로 (grades.web_basic과 같게)
    ours = {"HSTS 6개월+": f.get("hsts_age", 0) >= grades.HALF_YEAR or pre, "끼워 넣기 방지": bool(f.get("frame")),
            "nosniff": bool(f.get("nosniff")), "http 넘김": True if pre else f.get("redirect"), "CSP 있음": bool(f.get("csp"))}
    d = observatory(h)
    moz, raw = mozilla_cells(d)
    rows.append({"host": h, "our_grade": g.grade, "why": grades.why(g), "moz_grade": d["scan"].get("grade"),
                 "moz_score": d["scan"].get("score"), "ours": ours, "mozilla": moz, "mozilla_raw": raw})
    diff = [k for k in ours if ours[k] is not None and ours[k] != moz[k]]
    print(f"{h:38} 우리 {g.grade or '-'}  Mozilla {d['scan'].get('grade'):3} 다른 칸 {diff or '없음'}")

Path(__file__).with_name("observatory_compare.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
tot = agree = 0
for r in rows:
    for k, v in r["ours"].items():
        if v is None:
            continue
        tot += 1
        agree += v == r["mozilla"][k]
print(f"칸 일치 {agree}/{tot}")

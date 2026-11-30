"""무료 점검 등급 회귀 (2026-11-29): 경보·등급 묶음·안 된 항목을 기대값 표와 비교한다.

실행: python3 -m eval.regress_grades [--code] [--url] [--runs N] [--deadline 초, 기본 20] [--dump] [정답지 저장소 경로, 기본 ../vibe_vuln_apps]
- 코드: 정답지 웹앱 소스 10개(`apps/`) + 코드 사례 12개(`code_cases/`, 가짜 비밀값 채움)를 ⑤처럼(`complete=True`) `quick.quick_code`로.
- 주소: 정답지 배포본 10개 + 주인 허락받은 실제 앱·참고 사이트(`URL_TARGETS`)를 `quick.quick_url`로 (네트워크 필요, 사이트가 바뀌면 기대값도 바뀜).
- 기대값 `eval/ground_truth_grades.csv` (target, field, expected, note):
  field `alarms` = 경보 항목 번호(쉼표, 없으면 -), `grade:<묶음>` = S·A·B·C·F 또는 -(등급 없음), `bad` = 안 된 그 밖·다듬기 이름(쉼표, 없으면 -),
  `blocked` = yes/no. 표에 없는 묶음은 비교하지 않음(나오면 '표에 없음'으로 알림).
- `--runs N`: 같은 대상을 N번 돌려 한 번이라도 달라지면 '흔들림'으로 셈 (주소는 마감 9초라 느린 사이트에서 날 수 있음).
- `--dump`: 지금 결과를 표 꼴로 찍음 (기대값을 처음 만들 때 — 찍힌 값은 손으로 근거를 확인한 뒤에만 표에 옮길 것).
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

from eval.fake_secrets import fill
from scanner import quick
from scanner.checks import check_20_readme
from scanner.checks.check_20_readme import find_readme
from scanner.code_input import CodeFile, CodeInput, from_directory

URL_TARGETS = {
    # 정답지 배포본
    "u01": "https://vuln-01-memo-real.vercel.app", "u02": "https://vuln-02-meetup.vercel.app",
    "u03": "https://vuln-03-notice-realreal.vercel.app", "u04": "https://vuln-04-planner.vercel.app",
    "u05": "https://vuln-05-team-todo.vercel.app", "u06": "https://vuln-06-reading-log-real.vercel.app",
    "u07": "https://vuln-07-bakery-chatbot.vercel.app", "u08": "https://vuln-08-photo-outing.vercel.app",
    "u09": "https://vuln-09-lost-found.vercel.app", "u10": "https://vuln-10-flea-market.vercel.app",
    # 실제 앱 (주인 허락, 2026-11-27)·VIBEL·참고 사이트 (첫 화면 읽기만)
    "eoltype": "https://eoltype.vercel.app", "ridm": "https://ridm.ai", "jaram": "https://jaram.ai",
    "liferedux": "https://liferedux.ai", "enghelper": "https://enghelper.com", "atelier": "https://atelierlaunch.kr",
    "vibel": "https://vibe-value-com.vercel.app", "vibecode": "https://vibecode.kr",
    "quasarzone": "https://quasarzone.com",
    # 실제 사이트 3차 (2026-11-30, 사용자가 예시로 줌, 첫 화면·처리방침 읽기만) — 기대값은 손 확인 + Mozilla Observatory 칸 대조
    "b3_coding": "https://codinggunghap.com", "b3_bloomi": "https://bloomiworld.net", "b3_rogue": "https://rogue-survivor.netlify.app",
    "b3_crown": "https://crowndare.onrender.com", "b3_plain": "https://plainfeed.app", "b3_hanpan": "https://hanpanthe.com",
    "b3_nari": "https://narisecurity.blackmallangcow.com",
}  # 네이버는 이 클라우드 환경의 허용 목록에 없어 뺌 (2026-11-29 배포본 /api/score로 웹 A·처리방침 "정밀 점검에서" 확인)


def signature(res: dict) -> dict[str, str]:
    sig = {"alarms": ",".join(str(a["id"]) for a in res["alarms"]) or "-",
           "bad": ",".join(o["name"] for o in res["others"] + res["polish"] if not o["ok"]) or "-",
           "blocked": "yes" if res.get("blocked") else "no"}
    for g in res["grades"]:
        sig[f"grade:{g['key']}"] = g["grade"] or "-"
    return sig


def _with_root_gitignore(code: CodeInput, root: Path) -> CodeInput:
    """정답지는 한 저장소(모노레포)의 하위 폴더라 .gitignore가 저장소 맨 위에만 있음 → 폴더에 없으면 맨 위 것을 같이 넣음
    (regress_code의 20번 README와 같은 처리). 사례 폴더가 따로 둔 .gitignore가 있으면 그것만 씀."""
    top = root / ".gitignore"
    if any(f.path.rsplit("/", 1)[-1] == ".gitignore" for f in code.files) or not top.is_file():
        return code
    return CodeInput(code.files + [CodeFile(".gitignore", top.read_text(encoding="utf-8"))], code.complete, code.skipped)


def _app_quick(d: Path, root: Path) -> dict:
    """웹앱 폴더: 폴더에 README가 없으면 **20번만** 저장소 맨 위 README로 판정 (regress_code와 같음 — 다른 항목에 넣으면
    README의 사례 설명 글자를 19·21번이 문제로 잡음)."""
    code = _with_root_gitignore(from_directory(d), root)
    results = quick.code_results(code)
    if find_readme(code) is None and (root / "README.md").is_file():
        with_root = CodeInput(code.files + [CodeFile("README.md", (root / "README.md").read_text(encoding="utf-8"))],
                              code.complete, code.skipped)
        results = [check_20_readme.check(with_root) if r.item_id == 20 else r for r in results]
    return quick.summarize(results, "quick_code", code=code)


def code_targets(root: Path):
    for d in sorted((root / "apps").iterdir()):
        yield f"a{d.name[:2]}", lambda d=d: _app_quick(d, root)
    for d in sorted((root / "code_cases").iterdir()):
        yield d.name[:3], lambda d=d: quick.quick_code(_with_root_gitignore(fill(from_directory(d)), root))


def url_targets(deadline: float):
    for k, u in URL_TARGETS.items():
        yield k, lambda u=u: quick.quick_url(u, deadline)


def load_expected() -> dict[str, dict[str, str]]:
    out: dict[str, dict[str, str]] = {}
    path = Path(__file__).with_name("ground_truth_grades.csv")
    if path.is_file():
        for r in csv.DictReader(path.open(encoding="utf-8")):
            out.setdefault(r["target"], {})[r["field"]] = r["expected"]
    return out


def main(argv: list[str]) -> int:
    flags = {a for a in argv if a.startswith("--")}
    rest = [a for a in argv if not a.startswith("--")]
    runs, deadline = 1, 20.0  # 마감 20초: 판정 규칙을 재려고 (서비스는 9초 — 이 환경에서 느린 사이트는 9초면 처리방침까지 못 감)
    for opt in ("--runs", "--deadline"):
        if opt in argv:
            v = argv[argv.index(opt) + 1]
            rest.remove(v)
            runs, deadline = (int(v), deadline) if opt == "--runs" else (runs, float(v))
    root = Path(rest[0]) if rest else Path(__file__).resolve().parents[2] / "vibe_vuln_apps"
    do_code = "--code" in flags or "--url" not in flags
    do_url = "--url" in flags or "--code" not in flags
    targets = (list(code_targets(root)) if do_code else []) + (list(url_targets(deadline)) if do_url else [])
    expected = load_expected()

    cells = mism = shaky = 0
    for name, run in targets:
        sigs = [signature(run()) for _ in range(runs)]
        sig = sigs[0]
        if any(s != sig for s in sigs[1:]):
            shaky += 1
            print(f"~~ {name}: 흔들림 " + " | ".join(str(s) for s in sigs))
        if "--dump" in flags:
            for f, v in sorted(sig.items()):
                print(f"{name},{f},{v}")
            continue
        exp = expected.get(name)
        if exp is None:
            print(f"?? {name}: 기대값 없음 {sig}")
            continue
        for f, v in exp.items():
            cells += 1
            got = sig.get(f, "(없음)")
            if got != v:
                mism += 1
                print(f"XX {name} {f}: 점검 {got} / 기대 {v}")
        extra = [f for f in sig if f not in exp]
        if extra:
            print(f"?? {name}: 표에 없는 칸 " + ", ".join(f"{f}={sig[f]}" for f in extra))
    if "--dump" not in flags:
        print(f"대상 {len(targets)}개 × {runs}회, 칸 {cells}개, 불일치 {mism}건, 흔들림 {shaky}개")
    return 1 if mism or shaky else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

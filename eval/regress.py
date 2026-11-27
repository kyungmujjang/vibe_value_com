"""구현된 점검 항목을 정답지 배포본 10개에 돌려 `ground_truth.csv`와 비교한다 (회귀 확인용).

실행 (저장소 최상위에서, 배포 주소가 네트워크 허용 목록에 있어야 함):
    PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 -m eval.regress [앱번호 ...]

- 앱마다 키 수집 브라우저 1번 + 화면 점검 브라우저 1번(`scanner.browser_session`)만 띄우고 모든 항목이 같이 쓴다.
- 정답지는 운영자 본인 앱이므로 소유 인증 증표(`operator_proof`)를 넘겨 능동 점검(16번, 17번 잘못된 입력)까지 돌린다.
- 정답이 pass/fail인데 스캐너가 확인 불가를 내면 불일치로 센다 (확인 불가는 점수를 받지 못함).
- 근거에는 마스킹된 값만 나온다.
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

import inspect

from scanner.checks import (
    check_01_api_keys,
    check_02_payment_social_keys,
    check_03_db_admin_keys,
    check_06_db_rules,
    check_07_admin_no_auth,
    check_10_chatbot_leak,
    check_14_https,
    check_15_security_headers,
    check_16_exposed_files,
    check_17_error_leak,
    check_18_privacy_consent,
    check_23_mobile,
    check_24_title_og,
    check_25_unfinished,
    check_26_dev_settings,
    check_27_request_flood,
    check_28_button_visibility,
    check_31_business_info,
)
from scanner.browser_session import run_session
from scanner.collect import collect
from scanner.ownership import operator_proof
from scanner.result import Status

APPS = {
    "01": "https://vuln-01-memo-real.vercel.app/",
    "02": "https://vuln-02-meetup.vercel.app/",
    "03": "https://vuln-03-notice-realreal.vercel.app/",
    "04": "https://vuln-04-planner.vercel.app/",
    "05": "https://vuln-05-team-todo.vercel.app/",
    "06": "https://vuln-06-reading-log-real.vercel.app/",
    "07": "https://vuln-07-bakery-chatbot.vercel.app/",
    "08": "https://vuln-08-photo-outing.vercel.app/",
    "09": "https://vuln-09-lost-found.vercel.app/",
    "10": "https://vuln-10-flea-market.vercel.app/",
}
URL_CHECKS = [
    check_01_api_keys,
    check_02_payment_social_keys,
    check_03_db_admin_keys,
    check_06_db_rules,
    check_07_admin_no_auth,
    check_10_chatbot_leak,
    check_14_https,
    check_15_security_headers,
    check_16_exposed_files,
    check_17_error_leak,
    check_18_privacy_consent,
    check_23_mobile,
    check_24_title_og,
    check_25_unfinished,
    check_26_dev_settings,
    check_27_request_flood,
    check_28_button_visibility,
    check_31_business_info,
]
_TO_GT = {Status.PASS: "pass", Status.FAIL: "fail", Status.NOT_APPLICABLE: "na"}
# 정답(앱 설계상 정답)과 지금 배포본에서 맞는 출력이 다른 칸. ground_truth.csv 메모에 근거가 있다.
DEPLOY_STATE = {
    ("07", 10): "확인 불가",  # 2026-11-26 키 삭제로 챗봇이 모든 질문에 500 (정답은 pass: 0/9 유출)
}


def main(app_ids: list[str]) -> int:
    gt_path = Path(__file__).with_name("ground_truth.csv")
    gt = {(r["app_id"], int(r["item_id"])): r["expected"] for r in csv.DictReader(gt_path.open(encoding="utf-8"))}
    mismatches = 0
    for app in app_ids or list(APPS):
        url = APPS[app]
        session = run_session(url)  # 브라우저 점검 7개 항목이 같이 씀
        print(f"   (앱 {app} 브라우저 점검 1회 {session.seconds}초)")
        page, proof = collect(url), operator_proof(url)
        chat_probe = check_10_chatbot_leak.probe(url, proof=proof, page=page)  # 10번 질문 3개, 26번이 답변 재사용
        ctx = {"page": page, "proof": proof, "session": session, "chat_probe": chat_probe}
        for mod in URL_CHECKS:
            params = inspect.signature(mod.check).parameters
            r = mod.check(url, **{k: v for k, v in ctx.items() if k in params})
            got = _TO_GT.get(r.status, r.status.value)
            expected = DEPLOY_STATE.get((app, mod.ITEM_ID), gt[(app, mod.ITEM_ID)])
            ok = got == expected
            mismatches += not ok
            print(f"{'OK' if ok else 'XX'} 앱 {app} 항목 {mod.ITEM_ID:>2}: 스캐너 {got} / 정답 {expected}")
            for e in r.evidence:
                print(f"      {e}")
    print(f"불일치 {mismatches}건")
    return 1 if mismatches else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

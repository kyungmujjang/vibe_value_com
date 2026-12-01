"""유료 정밀 채점 결과 (2026-12-01 사용자 결정: 무료와 같은 **등급 묶음**으로 통일, 옛 0~100 점수는 안 씀).

무료(`quick.summarize`)와 같은 모양: 경보 → 등급 묶음 → 그 밖 → 다듬기, 여기에 유료만의 것을 더함
- 경보에 능동·LLM 항목(6 DB 열림·7 관리자·9 인젝션·10 챗봇 유출·16 민감 파일)이 더해짐
- 묶음 = 무료 묶음 + 유료만 판정하는 칸(AI 비용 LLM 판정·패키지 12·휴대폰·버튼 23+28·처리방침 18), **칸(필수·보너스)과 근거까지** 보여 줌
- 그 밖(8·19·27)·다듬기(24·25·26·22)·정보(29 데이터 가는 곳)
- 항목 31개 전부 상태·근거(`items`), `guide=True`면 고치는 법·AI 코딩 도구용 수정 문장(`scanner.guide`)
보증 표현 금지: 경보가 없으면 `clear`(화면에선 "키·DB 노출 없음" + "문제를 찾지 못했다고 해서 안전이 보장되는 것은 아닙니다").
총점·총합 등급은 만들지 않는다.
"""
from __future__ import annotations

from typing import Iterable, Optional

from scanner import grades
from scanner import guide as guide_mod
from scanner.grades import Cell, Group, grade_cells, missing_note
from scanner.items import describe, not_checked_reason
from scanner.result import CheckResult, Status
from scanner.scoring import ALL_ITEMS, INFO_ITEMS

REISSUE = "노출된 키는 이미 남이 봤을 수 있습니다. 지금 바로 재발급(폐기 후 새로 발급)하세요."
EVIDENCE_LINES = 5

# 경보 = 반쯤 열린 구멍이 없는 것 (무료 7개 + 유료만 보는 5개)
ALARM_TITLES = {1: "AI·개발 서비스 키 노출", 2: "결제·로그인 비밀 키 노출", 3: "DB 관리자 키 노출", 4: "키가 든 .env·git 기록",
                5: "AI 비용 제한 없음", 6: "DB가 누구에게나 열려 있음", 7: "관리자 화면이 로그인 없이 열림",
                9: "입력값이 쿼리·명령으로 실행됨", 10: "챗봇 지시문 유출", 11: "확인 없이 삭제",
                16: "소스맵·민감 파일 공개", 17: "에러 화면에 서버 내부 정보"}
KEY_ITEMS = (1, 2, 3, 4)
OTHER_TITLES = {8: "넓은 권한", 19: "내 개인정보", 27: "요청 폭주"}
POLISH_TITLES = {24: "공유 미리보기", 26: "배포 마무리", 25: "미완성 흔적", 22: "라이선스"}
URL_IN_GROUPS = (24, 26)  # 주소 결과에선 배포 완성도 묶음에 들어가 다듬기에서 뺌 (무료와 같음)
GRADE_ORDER = {"F": 0, "C": 1, "B": 2, "A": 3, "S": 4, None: 5}


def _ev(*rs: Optional[CheckResult]) -> list[str]:
    out: list[str] = []
    for r in rs:
        if r is not None and r.status in (Status.FAIL, Status.UNKNOWN):
            out += [e for e in r.evidence if e][:EVIDENCE_LINES]
    return out[:EVIDENCE_LINES]


def _ok(r: Optional[CheckResult]) -> Optional[bool]:
    return grades._ok(r.status) if r is not None else None


def ai_cost_paid(r: Optional[CheckResult]) -> Optional[Group]:
    """AI 비용(5번, 정밀은 LLM 판정): 실패 = F, 통과 = A(제한 있음), AI 호출 없음 = 묶음 안 보임, 그 밖 = 확인 불가."""
    if r is None or r.status is Status.NOT_APPLICABLE:
        return None
    if r.status is Status.FAIL:
        return Group("ai_cost", "AI 비용", "F", [Cell("호출 제한", False)], "호출 제한 없음")
    if r.status is Status.PASS:
        return Group("ai_cost", "AI 비용", "A", [Cell("호출 제한", True)], "")
    return Group("ai_cost", "AI 비용", None, [Cell("호출 제한", None)], "확인 불가")


def stability_paid(by: dict) -> Group:
    """실행 안정성 = 무료 칸(30·13·21, 보너스 20) + 정밀만 보는 패키지(12, 취약·없는 패키지)."""
    g = grades.stability_group({i: r.status for i, r in by.items()})
    if 12 in by and by[12].status is not Status.NOT_CHECKED:
        cells = g.cells[:3] + [Cell("패키지 안전", _ok(by[12]))] + g.cells[3:]
        return Group("stability", "실행 안정성", grade_cells(cells), cells, missing_note(cells))
    return g


def mobile_group(by: dict) -> Optional[Group]:
    """휴대폰·버튼 = 23(휴대폰 화면 폭) + 28(버튼 가시성), 둘 다 필수·보너스 없음 → 최고 A (2026-12-01)."""
    r23, r28 = by.get(23), by.get(28)
    if (r23 is None or r23.status is Status.NOT_CHECKED) and (r28 is None or r28.status is Status.NOT_CHECKED):
        return None
    cells = [Cell("휴대폰 화면 폭", _ok(r23)), Cell("버튼 보기 쉬움", _ok(r28))]
    return Group("mobile", "휴대폰·버튼", grade_cells(cells), cells, missing_note(cells))


def policy_paid(by: dict, policy: Optional[Group]) -> Optional[Group]:
    """처리방침 = 18번(개인정보 입력칸이 있는데 처리방침·동의가 없음 → F) + 처리방침 내용(`grades.policy_group`, 필수 4칸·보너스 1).
    입력칸이 없고(18 해당 없음) 처리방침 내용도 못 읽었으면 묶음을 안 보임."""
    r18 = by.get(18)
    if r18 is not None and r18.status is Status.FAIL:
        return Group("policy", "처리방침", "F", [Cell("처리방침·동의", False)], "개인정보 받는데 처리방침·동의 없음")
    if policy is not None and policy.grade is not None:
        return policy
    if r18 is not None and r18.status is Status.PASS:
        return Group("policy", "처리방침", None, [Cell("처리방침·동의", True)], "내용 확인 불가")
    return None


def _groups(by: dict, mode: str, extras: dict, code) -> list[Group]:
    st = {i: r.status for i, r in by.items()}
    fails = {i for i, r in by.items() if r.status is Status.FAIL}
    out: list[Optional[Group]] = []
    if mode == "url":
        out += [grades.exposure_group(by), grades.finish_group(by, extras.get("html", ""))]
        facts = extras.get("web")
        out.append(grades.web_basic(facts) if facts else Group("web", "웹 기본 보안", None, [], "확인 불가"))
        out += [policy_paid(by, extras.get("policy")), mobile_group(by)]
    else:
        if code is not None:
            out.append(grades.secrets_group(code, bool(fails & set(KEY_ITEMS))))
        out += [ai_cost_paid(by.get(5)), stability_paid(by)]
    if st.get(31) not in (None, Status.NOT_APPLICABLE, Status.NOT_CHECKED):
        out.append(grades.business_group(st.get(31)))
    groups = [g for g in out if g is not None]
    groups.sort(key=lambda g: GRADE_ORDER[g.grade])
    return groups


_GROUP_ITEMS = {"exposure": (1, 2, 3, 17), "finish": (24, 26), "web": (14, 15), "policy": (18,), "mobile": (23, 28),
                "secrets": (1, 2, 3, 4), "ai_cost": (5,), "stability": (30, 13, 21, 12, 20), "business": (31,)}


def build(results: Iterable[CheckResult], mode: str, *, guide: bool = False, platform: Optional[str] = None,
          tailored: Optional[dict[int, dict]] = None, extras: Optional[dict] = None, code=None) -> dict:
    """mode = "url" | "code". extras(주소) = {"web": grades.web_facts 결과, "html": 첫 화면 HTML, "policy": grades.policy_group 결과}.
    code(코드) = CodeInput (비밀값 관리 묶음의 .gitignore·.env.example 칸)."""
    results = list(results)
    extras = extras or {}
    by = {r.item_id: r for r in results}
    full = [by.get(i) or CheckResult(i, Status.NOT_CHECKED, [not_checked_reason(i, mode)]) for i in ALL_ITEMS + INFO_ITEMS]
    fails = {r.item_id for r in full if r.status is Status.FAIL}
    unknown_alarm = [i for i in ALARM_TITLES if by.get(i) is not None and by[i].status is Status.UNKNOWN]

    groups = _groups(by, mode, extras, code)
    items = []
    for r in full:
        d = describe(r.item_id)
        d.update(status=r.status.value, evidence=list(r.evidence))
        items.append(d)
    out = {
        "mode": mode,
        "alarms": [{"id": i, "title": t, "reissue": i in KEY_ITEMS, "evidence": _ev(by.get(i))} for i, t in ALARM_TITLES.items() if i in fails],
        "clear": not (fails & set(ALARM_TITLES)) and not unknown_alarm,
        "blocked": any("자동 요청을 막음" in e or "HTTP 403" in e for i in (1, 24) if i in by for e in by[i].evidence),
        "grades": [{"key": g.key, "name": g.name, "grade": g.grade, "why": grades.why(g),
                    "cells": [{"name": c.name, "ok": c.ok, "bonus": c.bonus} for c in g.cells],
                    "evidence": _ev(*(by.get(i) for i in _GROUP_ITEMS.get(g.key, ())))} for g in groups],
        "others": [{"id": i, "name": t, "ok": by[i].status is Status.PASS, "evidence": _ev(by[i])}
                   for i, t in OTHER_TITLES.items() if i in by and by[i].status in (Status.PASS, Status.FAIL)],
        "polish": [{"id": i, "name": t, "ok": by[i].status is Status.PASS, "evidence": _ev(by[i])}
                   for i, t in POLISH_TITLES.items()
                   if i in by and by[i].status in (Status.PASS, Status.FAIL) and not (mode == "url" and i in URL_IN_GROUPS)],
        "info": [{"id": 29, "name": "데이터 가는 곳", "evidence": list(by[29].evidence)}] if 29 in by and by[29].status is Status.INFO else [],
        "notices": [REISSUE] if fails & set(KEY_ITEMS[:3]) else [],
        "items": items,
    }
    if guide:
        out["guide"] = guide_mod.build(full, platform, tailored)
    return out

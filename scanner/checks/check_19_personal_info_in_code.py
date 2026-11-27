"""점검 항목 19: 내 개인정보가 코드에 포함.

실패 조건 (CLAUDE.md): 이메일(`example.com`·`noreply` 등 제외), `/Users/이름`·`C:\\Users\\이름` 경로, 휴대폰 번호.
- 제외하는 이메일: 예약 도메인(example.com/org/net, *.test·*.invalid·*.local·*.example, localhost),
  noreply·no-reply, GitHub noreply, 서비스 계정(*.gserviceaccount.com, 3번 근거), `git@`, 주소 안의 `user:pass@host`,
  `이미지@2x.png` 같은 파일 이름.
- 휴대폰: 010·011·016~019, 자리표시(010-0000-0000, 010-1234-5678, xxxx)는 제외.
- 근거에는 가린 값만 남긴다 (이메일 앞 2글자, 휴대폰 끝 4자리 가림, 경로는 사용자 이름 앞 1글자).
- lockfile은 검사하지 않는다.
"""
from __future__ import annotations

import re

from scanner.checks._code_patterns import local_paths
from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 19

_EMAIL = re.compile(r"(?<![\w.+/%-])([A-Za-z0-9._%+-]{1,64})@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.([A-Za-z]{2,24}))(?![\w-])")
_RESERVED = re.compile(r"(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|local|localhost|gserviceaccount\.com|"
                       r"users\.noreply\.github\.com|sentry\.io|ingest\.sentry\.io)$", re.IGNORECASE)
_NOREPLY_USER = re.compile(r"^(?:no-?reply|donotreply|do-not-reply|git|user|you|your|name|email|test|admin)$", re.IGNORECASE)
_FILE_TLD = {"png", "jpg", "jpeg", "gif", "svg", "webp", "js", "mjs", "css", "ts", "tsx", "jsx", "map", "json", "ico", "woff", "woff2", "avif"}
_PHONE = re.compile(r"(?<!\d)(01[016789])[-.\s]?(\d{3,4})[-.\s]?(\d{4})(?!\d)")
_FAKE_PHONE = {("0000", "0000"), ("1234", "5678"), ("000", "0000"), ("1111", "1111"), ("1234", "1234")}


# 일부러 공개하는 연락처 (개인정보 처리방침의 보호책임자 연락처는 법이 요구함). 그 줄이나 위아래 2줄에 이 단서가 있으면 뺀다.
# 2026-11-27 맞후임 js/legal.js `LEGAL_EMAIL` — 약관·처리방침 "문의" 칸에 쓰는 운영자 이메일을 '새어 나간 내 정보'로 잡았음.
_CONTACT_HINT = re.compile(r"(?i)문의|연락처|보호책임자|고객센터|contact|support|legal|privacy|inquir|mailto:")


def _public_contact(text: str, pos: int) -> bool:
    start = text.rfind("\n", 0, pos)
    for _ in range(2):
        start = text.rfind("\n", 0, max(0, start))
    end = pos
    for _ in range(3):
        nxt = text.find("\n", end + 1)
        end = len(text) if nxt == -1 else nxt
    return bool(_CONTACT_HINT.search(text[max(0, start):end]))


def _mask_email(user: str, domain: str) -> str:
    return user[:2] + "***@" + domain


def scan_text(text: str) -> list[str]:
    found = []
    for m in _EMAIL.finditer(text):
        user, domain, tld = m.group(1), m.group(2), m.group(3).lower()
        before = text[max(0, m.start() - 3):m.start()]
        if tld in _FILE_TLD or _RESERVED.search(domain) or _NOREPLY_USER.match(user) or before.endswith("//") or ":" in user:
            continue
        if before.endswith(":") and "://" in text[max(0, m.start() - 80):m.start()]:
            continue  # https://user:pass@host 의 일부
        if _public_contact(text, m.start()):
            continue  # 처리방침·문의 칸의 공개 연락처
        found.append(f"이메일 {_mask_email(user, domain)}")
    for m in _PHONE.finditer(text):
        if (m.group(2), m.group(3)) in _FAKE_PHONE or len(set(m.group(2) + m.group(3))) == 1:
            continue
        found.append(f"휴대폰 번호 {m.group(1)}-{m.group(2)[:1]}***-****")
    for prefix, user in local_paths(text):
        found.append(f"내 PC 경로 {prefix.replace(user, user[:1] + '***')}")
    return found


LISTING_MIN = 4  # 한 파일에 서로 다른 이메일·휴대폰이 이만큼 이상이면 "내 정보"가 아니라 목록(공공 데이터·연락처 표)으로 본다


def _listing_kinds(text: str) -> set[str]:
    """이메일·휴대폰 중 한 파일에 서로 다른 값이 LISTING_MIN개 이상인 종류 (가리기 전 값으로 셈 — 가린 값은 서로 같아 보임).
    2026-11-27 맞후임: 국방부 복지시설 공공 데이터의 업소 번호 6개를 '내 번호'로 잡음. 내 PC 경로는 목록이 될 일이 없어 그대로 본다."""
    phones = {m.group(0) for m in _PHONE.finditer(text)
              if (m.group(2), m.group(3)) not in _FAKE_PHONE and len(set(m.group(2) + m.group(3))) > 1}
    emails = {m.group(0).lower() for m in _EMAIL.finditer(text)}
    return {k for k, vals in (("휴대폰", phones), ("이메일", emails)) if len(vals) >= LISTING_MIN}


def check(code: CodeInput) -> CheckResult:
    evidence: dict[str, list[str]] = {}
    skipped: list[str] = []
    for path, text in code.sources():
        found = list(dict.fromkeys(scan_text(text)))
        listing = _listing_kinds(text)
        if listing:
            skipped.append(path)
        for item in found:
            if any(item.startswith(k) for k in listing):
                continue
            evidence.setdefault(item, [])
            if path not in evidence[item]:
                evidence[item].append(path)
    note = [f"연락처가 {LISTING_MIN}개 이상 든 목록 파일은 '내 정보'가 아니라고 보고 뺌: {', '.join(skipped[:3])}"] if skipped else []
    if evidence:
        return CheckResult(ITEM_ID, Status.FAIL, [f"{k} (위치: {', '.join(v)})" for k, v in evidence.items()] + note)
    return CheckResult(ITEM_ID, Status.PASS, [f"파일 {len(code.sources())}개에서 이메일·휴대폰·내 PC 경로를 찾지 못함"] + note)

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
        found.append(f"이메일 {_mask_email(user, domain)}")
    for m in _PHONE.finditer(text):
        if (m.group(2), m.group(3)) in _FAKE_PHONE or len(set(m.group(2) + m.group(3))) == 1:
            continue
        found.append(f"휴대폰 번호 {m.group(1)}-{m.group(2)[:1]}***-****")
    for prefix, user in local_paths(text):
        found.append(f"내 PC 경로 {prefix.replace(user, user[:1] + '***')}")
    return found


def check(code: CodeInput) -> CheckResult:
    evidence: dict[str, list[str]] = {}
    for path, text in code.sources():
        for item in scan_text(text):
            evidence.setdefault(item, [])
            if path not in evidence[item]:
                evidence[item].append(path)
    if evidence:
        return CheckResult(ITEM_ID, Status.FAIL, [f"{k} (위치: {', '.join(v)})" for k, v in evidence.items()])
    return CheckResult(ITEM_ID, Status.PASS, [f"파일 {len(code.sources())}개에서 이메일·휴대폰·내 PC 경로를 찾지 못함"])

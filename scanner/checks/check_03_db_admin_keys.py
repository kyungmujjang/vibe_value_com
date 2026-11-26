"""점검 항목 3: DB 관리자 키가 HTML/JS(또는 붙여넣은 코드)에 노출되어 있는지 탐지한다.

실패로 보는 것 (RLS·보안 규칙을 무시하고 DB 전체를 읽고 쓸 수 있는 키):
- Supabase 예전 형식 JWT 중 해독했을 때 `role`이 `service_role`인 것.
- Supabase 새 형식 비밀 키 `sb_secret_...`.
- Google(Firebase) 서비스 계정 JSON: `"type":"service_account"`와 비밀 키 블록(`-----BEGIN PRIVATE KEY-----`)이 같은 파일에 있음.

정상(공개용)으로 보는 것: `role`이 `anon`인 JWT, `sb_publishable_...`, Firebase 웹 `apiKey`(AIza...).
JWT는 서명을 검증하지 않고 내용만 읽는다 — 키의 권한 표시를 보려는 것이고, 진짜인지는 따지지 않는다.
"""
from __future__ import annotations

import base64
import json
import re
from typing import Callable, Iterable, Optional

from scanner.checks._secrets import Findings, run_on_url
from scanner.collect import Fetch, PageSources
from scanner.result import CheckResult

ITEM_ID = 3

_JWT = re.compile(r"(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{10,}")
SB_SECRET = re.compile(r"(?<![A-Za-z0-9_])sb_secret_[A-Za-z0-9_-]{10,}")
# 따옴표가 \" 로 바뀐 JSON 문자열 안의 형태도 받는다.
_SERVICE_ACCOUNT = re.compile(r"""\\*["']type\\*["']\s*:\s*\\*["']service_account\\*["']""")
_PRIVATE_KEY = re.compile(
    r"-----BEGIN (?:RSA |EC )?PRIVATE KEY-----(?P<body>.{20,}?)-----END (?:RSA |EC )?PRIVATE KEY-----",
    re.DOTALL,
)
_PROJECT_ID = re.compile(r"""\\*["']project_id\\*["']\s*:\s*\\*["']([a-z0-9-]{4,40})\\*["']""")


def jwt_payload(token: str) -> Optional[dict]:
    """JWT 가운데 부분을 해독한다. 형식이 깨졌으면 None."""
    try:
        part = token.split(".")[1]
        data = base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))
        payload = json.loads(data)
    except (IndexError, ValueError):
        return None
    return payload if isinstance(payload, dict) else None


def scan_texts(sources: Iterable[tuple[str, str]]) -> CheckResult:
    """sources: (출처 이름, 내용) 목록. 발견된 관리자 키를 마스킹해 근거로 담는다."""
    found = Findings()
    for origin, text in sources:
        for m in _JWT.finditer(text):
            payload = jwt_payload(m.group(0))
            if payload and payload.get("role") == "service_role":
                where = payload.get("ref")
                kind = "Supabase service_role 키(JWT)" + (f", 프로젝트 {where}" if isinstance(where, str) else "")
                found.add(kind, m.group(0), origin)
        for m in SB_SECRET.finditer(text):
            found.add("Supabase 비밀 키(sb_secret_)", m.group(0), origin)
        if _SERVICE_ACCOUNT.search(text):
            for m in _PRIVATE_KEY.finditer(text):
                pid = _PROJECT_ID.search(text)
                kind = "Google 서비스 계정 비밀 키" + (f"(project_id {pid.group(1)})" if pid else "")
                # 비밀 키 본문은 한 글자도 보여 주지 않는다.
                found.add(kind, m.group("body"), origin, "-----BEGIN PRIVATE KEY----- ...")
    return found.result(ITEM_ID)


def check(
    url: str,
    fetch: Optional[Fetch] = None,
    browser: Optional[Callable[[str], PageSources]] = None,
    page: Optional[PageSources] = None,
) -> CheckResult:
    """배포 주소 점검. 상태 규칙과 인자 뜻은 `scanner.checks._secrets.run_on_url`."""
    return run_on_url(ITEM_ID, scan_texts, url, fetch, browser, page)

"""점검 항목 18: 개인정보 수집하는데 처리방침·동의 없음.

실패 조건 (CLAUDE.md): 이메일·전화·이름·비밀번호 입력칸이 있는데 "개인정보" 처리방침 링크 또는 동의(체크·문구)가 없음.
입력칸이 없으면 해당 없음.

- 실제 브라우저로 첫 화면을 열고 그려진 입력칸을 본다 (단일 페이지 앱은 JS가 폼을 그림). 아무것도 입력·제출하지 않는다.
  닫힌 대화 상자 안의 폼도 센다 (보이지 않아도 입력칸이 있으면 수집 화면이 있는 것).
- 개인정보 입력칸: type email·tel·password, autocomplete(name·email·tel 등), 또는 이름표·placeholder·aria-label·name/id에
  이메일·전화·휴대폰·연락처·비밀번호·이름·성명 단서.
  "이름"은 앞에 다른 낱말이 붙으면(책 이름, 부스 이름) 사람 이름이 아니므로 뺀다. 단 신청자·참가자·보호자 이름 등은 센다.
- 처리방침·동의로 인정: 글자에 "개인정보"(또는 privacy)가 든 **링크나 버튼**(맞후임·8호: 버튼 + 대화 상자 "개인정보 처리 안내"),
  또는 화면 글자에 "개인정보"와 "동의"가 함께 있음(동의 체크·문구).
- 한계: 첫 화면만 본다 (가입 폼이 /signup에만 있으면 해당 없음으로 나옴). 처리방침 내용(시행일·보유 기간 등)은 아직 안 본다.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Callable, Optional

from scanner.browser import open_page
from scanner.result import CheckResult, Status

ITEM_ID = 18
SETTLE_MS = 2000

PI_TYPES = {"email": "이메일", "tel": "전화번호", "password": "비밀번호"}
PI_AUTOCOMPLETE = re.compile(r"^(?:name|given-name|family-name|additional-name|email|tel|tel-national|new-password|current-password|username|bday|street-address|postal-code)$")
_PERSON = r"(?:신청자|참가자|보호자|예약자|대표자|담당자|본인|회원|고객|학생|학부모|작성자|판매자|셀러|주문자|수령인|받는\s?분|구매자|성명)"
PI_TEXT: dict[str, re.Pattern[str]] = {
    "이메일": re.compile(r"이메일|e-?mail", re.IGNORECASE),
    "전화번호": re.compile(r"전화|휴대폰|핸드폰|연락처|phone|mobile", re.IGNORECASE),
    "비밀번호": re.compile(r"비밀번호|password|passwd", re.IGNORECASE),
    "이름": re.compile(rf"^\s*\[?(?:필수|선택)?\]?\s*(?:이름|성명|성함|실명|본명)|{_PERSON}\s?이름|(?:full|your|real)\s?name|^\s*name\s*$", re.IGNORECASE),
}
PI_ATTR = re.compile(r"^(?:e?mail|phone|tel|mobile|password|passwd|pw|name|fullname|full_name|realname|username|user_name)$", re.IGNORECASE)

_POLICY = re.compile(r"개인\s?정보|privacy", re.IGNORECASE)
_CONSENT = re.compile(r"동의|agree", re.IGNORECASE)


@dataclass(frozen=True)
class Field:
    type: str
    name: str = ""
    autocomplete: str = ""
    label: str = ""  # 이름표 + placeholder + aria-label을 이은 글자


@dataclass
class FormScan:
    status: int
    fields: list[Field] = field(default_factory=list)
    controls: list[str] = field(default_factory=list)  # 링크·버튼 글자
    text: str = ""


def pi_kind(f: Field) -> Optional[str]:
    """개인정보 입력칸이면 종류, 아니면 None."""
    t = f.type.lower()
    if t in ("hidden", "submit", "button", "checkbox", "radio", "file", "range", "color", "reset", "image"):
        return None
    if t in PI_TYPES:
        return PI_TYPES[t]
    if PI_AUTOCOMPLETE.match(f.autocomplete.strip().lower()):
        return "이름" if "name" in f.autocomplete else ("이메일" if "email" in f.autocomplete else "전화번호")
    for kind, pat in PI_TEXT.items():
        if pat.search(f.label):
            return kind
    if PI_ATTR.match(f.name.strip()):
        n = f.name.lower()
        return "이메일" if "mail" in n else "전화번호" if n in ("phone", "tel", "mobile") else "비밀번호" if n.startswith("pass") or n == "pw" else "이름"
    return None


def has_policy_or_consent(controls: list[str], text: str) -> Optional[str]:
    for c in controls:
        if _POLICY.search(c):
            return f"처리방침 링크·버튼: {c.strip()[:30]!r}"
    for line in text.splitlines():
        if _POLICY.search(line) and _CONSENT.search(line):
            return f"동의 문구: {line.strip()[:40]!r}"
    return None


_SCAN_JS = """() => {
  const fields = Array.from(document.querySelectorAll('input, textarea, select')).map(e => ({
    type: (e.tagName === 'INPUT' ? (e.getAttribute('type') || 'text') : e.tagName).toLowerCase(),
    name: e.getAttribute('name') || e.id || '',
    autocomplete: e.getAttribute('autocomplete') || '',
    label: [Array.from(e.labels || []).map(l => l.innerText).join(' '), e.getAttribute('placeholder') || '',
            e.getAttribute('aria-label') || '',
            (e.getAttribute('aria-labelledby') || '').split(/\\s+/).map(id => (document.getElementById(id) || {}).textContent || '').join(' ')]
           .join(' ').replace(/\\s+/g, ' ').trim()}));
  const controls = Array.from(document.querySelectorAll('a[href], button, [role=button], [role=link], summary'))
    .map(e => (e.textContent || e.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim()).filter(Boolean);
  return {fields, controls, text: (document.body && document.body.innerText) || ''};
}"""


def scan_forms_on(ctx, tab, status: int) -> FormScan:
    """이미 열린 화면에서 읽는다 (합친 브라우저 점검 `scanner.browser_session`이 씀)."""
    out = FormScan(status)
    if out.status == 0 or out.status >= 400:
        return out
    info = tab.evaluate(_SCAN_JS)
    out.fields = [Field(**f) for f in info["fields"]]
    out.controls, out.text = info["controls"], info["text"]
    return out


def scan_forms(url: str) -> FormScan:
    with open_page(url, SETTLE_MS) as (ctx, tab, status):
        return scan_forms_on(ctx, tab, status)


def judge(s: FormScan) -> CheckResult:
    if s.status == 0 or s.status >= 400:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"첫 화면이 열리지 않음 (HTTP {s.status or '응답 없음'})"])
    kinds = list(dict.fromkeys(k for k in (pi_kind(f) for f in s.fields) if k))
    if not kinds:
        return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, ["이메일·전화·이름·비밀번호 입력칸 없음 (첫 화면)"])
    found = has_policy_or_consent(s.controls, s.text)
    collected = f"개인정보 입력칸: {'·'.join(kinds)}"
    if found:
        return CheckResult(ITEM_ID, Status.PASS, [collected, found])
    return CheckResult(ITEM_ID, Status.FAIL, [
        f"{collected} — 그런데 '개인정보' 처리방침 링크도, 수집·이용 동의(체크·문구)도 없음"])


def check(url: str, scan: Optional[Callable[[str], FormScan]] = None, session=None, **_: object) -> CheckResult:
    if session is not None:
        scan = lambda _u: session.get("forms")  # noqa: E731
    try:
        s = (scan or scan_forms)(url)
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"브라우저 점검 실패 ({type(e).__name__})"])
    return judge(s)

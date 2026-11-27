"""점검 항목 31: 결제는 받는데 사업자 정보 표시가 없음 (2026-11-27 추가, 국내 법 — 실제 웹 사례 분석에서 나옴).

근거: 전자상거래법 제10조·제13조 — 통신판매업자는 상호·대표자·주소·전화·사업자등록번호·통신판매업 신고번호 등을
화면에 표시해야 한다 (흔히 하단 정보). 법률 자문이 아니라 "표시가 보이는가"만 본다.

판정 (글자 규칙만 — 무료·정밀 점검이 같은 함수를 쓴다):
- 결제 단서(토스페이먼츠·포트원/아임포트·카카오페이·네이버페이·KG이니시스·나이스페이·Stripe·PayPal·Paddle·Lemon Squeezy SDK·주소)가 없으면 **해당 없음**.
- 한국어 화면이 아니면 해당 없음 (국내 법 기준).
- 결제 단서가 있고 **사업자등록번호**(이름표 + `000-00-00000` 꼴, 또는 공정위 사업자정보 확인 링크)가 보이면 통과.
  통신판매업 신고번호는 간이과세자·소규모 거래 등 면제가 있어 없어도 실패로 보지 않고 근거에 "안 보임"만 적는다.
- 첫 화면 HTML·JS에 없으면 같은 사이트의 약관·사업자·회사·개인정보 페이지 **3개까지** 열어 본다(일반 방문과 같은 GET) —
  HTML 링크, JS 속 경로 글자, 흔한 주소(`/terms/`·`/privacy/`). 법도 "연결 화면" 표시를 허용한다(liferedux: 약관 페이지에 있음).
  그래도 없으면 실패. 받지 못한 파일이 있으면 단정하지 않고 확인 불가.
- 코드 입력: 프로젝트 전체(zip·저장소)면 같은 기준, 붙여 넣은 일부 파일이면 "없음"을 단정하지 않고 미점검.
한계: 바깥 결제 페이지로 넘기기만 하는 앱(결제 SDK·주소가 화면 코드에 없음)은 해당 없음으로 나옴.
"""
from __future__ import annotations

import re
from typing import Callable, Optional
from urllib.parse import urljoin, urlparse

from scanner.code_input import CodeInput
from scanner.collect import PageSources, collect_static, default_fetch
from scanner.result import CheckResult, Status

ITEM_ID = 31
MAX_LINKED = 3  # 열어 보는 약관·회사 정보 페이지 수 (시도는 4번까지)

PAYMENT = {
    "토스페이먼츠": re.compile(r"js\.tosspayments\.com|api\.tosspayments\.com|@tosspayments/|\bloadTossPayments\b|\bTossPayments\s*\("),
    "포트원·아임포트": re.compile(r"cdn\.portone\.io|cdn\.iamport\.kr|@portone/|\bIMP\.(?:init|request_pay)\b|\bPortOne\.requestPayment\b"),
    "카카오페이": re.compile(r"kapi\.kakao\.com/v1/payment|online-pay\.kakao\.com"),
    "네이버페이": re.compile(r"nsp\.pay\.naver\.com|pay\.naver\.com/sdk|\bNaver\.Pay\.create\b"),
    "KG이니시스": re.compile(r"stdpay\.inicis\.com|mobile\.inicis\.com"),
    "나이스페이": re.compile(r"pay\.nicepay\.co\.kr|\bAUTHNICE\b"),
    "Stripe": re.compile(r"js\.stripe\.com|checkout\.stripe\.com|buy\.stripe\.com|\bloadStripe\s*\("),
    "PayPal": re.compile(r"paypal\.com/sdk/js|paypalobjects\.com/api/checkout"),
    "Paddle": re.compile(r"cdn\.paddle\.com/paddle"),
    "Lemon Squeezy": re.compile(r"app\.lemonsqueezy\.com/js|\.lemonsqueezy\.com/checkout"),
}
_BIZ_NO = re.compile(r"(?<!\d)\d{3}\s?-\s?\d{2}\s?-\s?\d{5}(?!\d)")
_BIZ_LABEL = re.compile(r"사업자\s*(?:등록)?\s*번호|사업자번호|Business\s+Registration", re.IGNORECASE)
_FTC_LINK = re.compile(r"ftc\.go\.kr/bizCommPop|ftc\.go\.kr/www/bizCommList")
_MAIL_ORDER = re.compile(r"통신\s*판매\s*업?\s*(?:신고)?\s*(?:번호)?")
_HANGUL = re.compile(r"[가-힣]")
LABEL_WINDOW = 80  # 이름표와 번호 사이 글자 수
_LINK = re.compile(r"""<a\b[^>]*\bhref\s*=\s*["']([^"'#]+)["'][^>]*>(.*?)</a>""", re.IGNORECASE | re.DOTALL)
_LINK_HINT = re.compile(r"약관|사업자|회사|소개|개인정보|terms|legal|company|about|privacy|policy|business", re.IGNORECASE)


def payment_kinds(texts: list[str]) -> list[str]:
    return [kind for kind, pat in PAYMENT.items() if any(pat.search(t) for t in texts)]


def has_business_number(text: str) -> bool:
    if _FTC_LINK.search(text):
        return True
    for m in _BIZ_LABEL.finditer(text):
        if _BIZ_NO.search(text, m.end(), m.end() + LABEL_WINDOW):
            return True
    return False


def _verdict(kinds: list[str], texts: list[str], where: str) -> CheckResult:
    pay = f"결제 단서: {', '.join(kinds)}"
    mail = "통신판매업 신고번호도 보임" if any(_MAIL_ORDER.search(t) for t in texts) else \
        "통신판매업 신고번호는 안 보임 (간이과세자 등은 면제일 수 있음)"
    return CheckResult(ITEM_ID, Status.PASS, [pay, f"사업자등록번호 표시 있음 ({where})", mail])


def judge_texts(texts: list[str], complete: bool, where: str,
                linked: Callable[[], tuple[list[str], list[str]]] = lambda: ([], []),
                problems: Optional[list[str]] = None) -> CheckResult:
    kinds = payment_kinds(texts)
    if not kinds:
        return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, ["결제 SDK·결제 주소를 찾지 못함"])
    if sum(len(_HANGUL.findall(t)) for t in texts) < 20:
        return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, [f"결제 단서: {', '.join(kinds)}", "한국어 화면이 아님 (국내 전자상거래법 기준)"])
    if any(has_business_number(t) for t in texts):
        return _verdict(kinds, texts, where)
    more, missed = linked()
    if any(has_business_number(t) for t in more):
        return _verdict(kinds, texts + more, "약관·회사 정보 페이지")
    problems = list(problems or []) + missed
    if problems:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"결제 단서: {', '.join(kinds)}", "사업자등록번호를 못 찾았지만 받지 못한 파일이 있음"] + problems[:3])
    if not complete:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, [f"결제 단서: {', '.join(kinds)}", "붙여 넣은 파일에는 사업자 정보가 없음 (다른 파일에 있을 수 있어 단정하지 않음)"])
    return CheckResult(ITEM_ID, Status.FAIL, [
        f"결제 단서: {', '.join(kinds)}",
        f"사업자등록번호 표시를 찾지 못함 ({where}{' + 약관·회사 정보 페이지 ' + str(len(more)) + '개' if more else ''})",
        "상호·대표자·주소·전화·사업자등록번호·통신판매업 신고번호를 화면 하단 등에 표시해야 합니다 (전자상거래법)",
    ])


_JS_PATH = re.compile(r"""["'`](/[\w./-]{0,40}(?:terms|privacy|legal|about|company|policy|business)[\w./-]{0,20})["'`]""", re.IGNORECASE)
FALLBACK_PATHS = ("/terms/", "/privacy/")  # 링크를 실행 중에 만드는 앱(liferedux 실측: /{언어}/terms/)을 위해 흔한 주소 2개


def _candidates(page: PageSources) -> list[str]:
    html = dict(page.sources).get(page.url) or ""
    found = [urljoin(page.url, href.strip()) for href, label in _LINK.findall(html)
             if _LINK_HINT.search(label) or _LINK_HINT.search(href)]
    for _, text in page.sources:
        found += [urljoin(page.url, m.group(1)) for m in _JS_PATH.finditer(text)]
    found += [urljoin(page.url, p) for p in FALLBACK_PATHS]
    host = urlparse(page.url).netloc
    return [u for u in dict.fromkeys(found) if urlparse(u).netloc == host and u.rstrip("/") != page.url.rstrip("/")
            and not re.search(r"\.(?:js|css|png|jpe?g|svg|webp|ico|json)(?:\?|$)", u)]


def _linked_pages(page: PageSources, fetch: Callable[[str], str]) -> tuple[list[str], list[str]]:
    """약관·회사 정보 페이지 몇 개 (일반 방문과 같은 GET). 첫 화면과 같은 내용(단일 페이지 앱의 대체 응답)은 버린다.
    돌려주는 것: (받은 본문, 못 받은 이유). 없는 주소(4xx)는 정상 — 시간 초과·연결 실패만 "못 받음"으로 센다 (없다고 단정하지 않게)."""
    import requests

    home = dict(page.sources).get(page.url) or ""
    out, missed = [], []
    for u in _candidates(page)[:MAX_LINKED + 1]:
        try:
            body = fetch(u)
        except requests.HTTPError:
            continue
        except Exception as e:
            missed.append(f"약관·회사 정보 페이지를 받지 못함 ({type(e).__name__})")
            continue
        if body and body != home:
            out.append(body)
        if len(out) >= MAX_LINKED:
            break
    return out, missed


def check(url: str, page: Optional[PageSources] = None, fetch: Optional[Callable[[str], str]] = None, **_: object) -> CheckResult:
    fetch = fetch or default_fetch
    if page is None:
        page = collect_static(url, fetch)
    if not page.sources:
        return CheckResult(ITEM_ID, Status.UNKNOWN, list(page.problems) or ["첫 화면을 받지 못함"])
    texts = [t for _, t in page.sources]
    return judge_texts(texts, complete=True, where="첫 화면 HTML·JS", linked=lambda: _linked_pages(page, fetch),
                       problems=list(page.problems))


def check_code(code: CodeInput) -> CheckResult:
    texts = [t for _, t in code.sources()]
    if not texts:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, ["코드 파일이 없음"])
    return judge_texts(texts, complete=code.complete, where="프로젝트 파일")

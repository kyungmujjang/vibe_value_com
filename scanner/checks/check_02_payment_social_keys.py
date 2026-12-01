"""점검 항목 2: 결제·소셜 로그인 비밀 키가 HTML/JS(또는 붙여넣은 코드)에 노출되어 있는지 탐지한다.

두 가지 방식으로 찾는다.
1. 형식만으로 구분되는 키 — 토스페이먼츠 시크릿 키 `test_sk_`·`live_sk_`·`test_gsk_`·`live_gsk_`.
   클라이언트 키(`_ck_`·`_gck_`)는 브라우저용 공개 키라 정상.
2. 형식만으로는 공개 키와 구분되지 않는 키 — 변수·속성 이름 단서가 있어야 실패로 본다.
   - 카카오 Admin 키: 32자 16진수로 JS 키·REST 키와 모양이 같다 → 이름에 kakao + admin,
     또는 `KakaoAK <키>` 인증 머리글.
   - 카카오 Client Secret: 이름에 kakao + secret.
   - 네이버 Client Secret: 10자 정도 영숫자 → 이름에 naver + secret.
   - 포트원(아임포트) API Secret: 접두어 없음 → 이름에 portone·iamport·imp + secret.
   카카오 JS 키(`KAKAO_JS_KEY`), 네이버 Client ID, 포트원 store id·channel key는 공개용이라 보지 않는다.

한계: 이름 단서가 압축으로 사라지면(지역 변수 `a="..."`) 2번 방식의 키는 못 찾는다.
속성 이름·환경 변수 이름(`{KAKAO_ADMIN_KEY:"..."}`, `import.meta.env` 치환 결과)은 압축 후에도 남는다.
"""
from __future__ import annotations

import re
from typing import Callable, Iterable, Optional

from scanner.checks._secrets import Findings, mask, run_on_url
from scanner.collect import Fetch, PageSources
from scanner.result import CheckResult

ITEM_ID = 2

# 형식만으로 비밀 키인 것. 앞에 영숫자가 붙으면 다른 단어의 일부이므로 제외.
TOSS_SECRET = re.compile(r"(?<![A-Za-z0-9])(?:test|live)_g?sk_[A-Za-z0-9_]{10,}")

# 이름 단서 + 따옴표로 감싼 값: KAKAO_ADMIN_KEY:`...`, "X-Naver-Client-Secret": "...", naverSecret = '...'
# JSON이 문자열 안에 들어가 따옴표가 \" 로 바뀐 경우도 받는다.
_NAMED_QUOTED = re.compile(
    r"""(?P<name>[A-Za-z_$][\w$-]*)\\?["'`]?\s*[:=]\s*\\?(?P<q>["'`])(?P<val>[^"'`\\\s]{8,200})\\?(?P=q)"""
)
# .env 파일 형식 (붙여넣은 코드·번들에 .env가 통째로 들어간 경우): KAKAO_ADMIN_KEY=abc...
_NAMED_ENV = re.compile(
    r"""(?m)^[ \t]*(?:export[ \t]+)?(?P<name>[A-Za-z_][\w]*)[ \t]*=[ \t]*(?P<val>[^\s"'`#]{8,200})[ \t]*$"""
)
_KAKAO_AK = re.compile(r"KakaoAK\s+(?P<val>[0-9a-fA-F]{32})(?![0-9a-fA-F])")

# 이름 단서 → (종류, 값 형식)
_HEX32 = re.compile(r"[0-9a-fA-F]{32}")
_ALNUM = re.compile(r"[A-Za-z0-9_-]{8,200}")
_PLACEHOLDER = re.compile(r"your|example|placeholder|sample|dummy|changeme|xxxx|\*\*\*|<|\$\{", re.IGNORECASE)


def _tokens(name: str) -> set[str]:
    """KAKAO_ADMIN_KEY, kakaoAdminKey, X-Naver-Client-Secret → 소문자 단어 집합."""
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", name)
    return {t for t in re.split(r"[^A-Za-z0-9]+", spaced.lower()) if t}


def classify_name(name: str) -> Optional[tuple[str, re.Pattern[str]]]:
    """이름 단서로 비밀 키 종류와 값 형식을 고른다. 붙여 쓴 이름(kakaoadminkey)도 잡도록 글자 포함도 본다.
    "imp"는 다른 단어(import·important)에 흔히 들어가므로 단어 단독일 때만 인정한다."""
    t = _tokens(name)
    low = name.lower()

    def has(w: str) -> bool:
        return w in t or w in low

    if has("kakao") and has("admin"):
        return "카카오 Admin 키", _HEX32
    if has("kakao") and has("secret"):
        return "카카오 Client Secret", _ALNUM
    if has("naver") and has("secret"):
        return "네이버 Client Secret", _ALNUM
    if (has("portone") or has("iamport") or "imp" in t) and has("secret"):
        return "포트원 API Secret", _ALNUM
    return None


def _looks_real(val: str) -> bool:
    if _PLACEHOLDER.search(val):
        return False
    if len(set(val)) <= 2:  # "00000000", "abababab"
        return False
    return True


def scan_texts(sources: Iterable[tuple[str, str]], found: Optional[Findings] = None) -> CheckResult:
    """sources: (출처 이름, 내용) 목록. 발견된 비밀 키를 마스킹해 근거로 담는다."""
    found = Findings() if found is None else found  # 4번 git 기록 비교는 밖에서 넘겨 지문을 모음
    for origin, text in sources:
        for m in TOSS_SECRET.finditer(text):
            key = m.group(0)
            kind = "토스페이먼츠 시크릿 키" + (" (실결제용 live)" if key.startswith("live") else "")
            found.add(kind, key, origin)
        for m in _KAKAO_AK.finditer(text):
            found.add("카카오 Admin 키(KakaoAK 인증 머리글)", m.group("val"), origin)
        for regex in (_NAMED_QUOTED, _NAMED_ENV):
            for m in regex.finditer(text):
                name, val = m.group("name"), m.group("val")
                hit = classify_name(name)
                if hit is None:
                    continue
                kind, shape = hit
                if not shape.fullmatch(val) or not _looks_real(val):
                    continue
                found.add(f"{kind}({name})", val, origin, mask(val))
    return found.result(ITEM_ID)


def check(
    url: str,
    fetch: Optional[Fetch] = None,
    browser: Optional[Callable[[str], PageSources]] = None,
    page: Optional[PageSources] = None,
) -> CheckResult:
    """배포 주소 점검. 상태 규칙과 인자 뜻은 `scanner.checks._secrets.run_on_url`."""
    return run_on_url(ITEM_ID, scan_texts, url, fetch, browser, page)

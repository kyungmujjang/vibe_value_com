"""점검 항목 26: 개발용 설정이 배포본에 남음.

실패 조건 (CLAUDE.md): 결제 테스트 키(`test_`), 개발용 빌드 흔적, 디버그 표시,
AI 답변의 생각 과정 태그(`<reasoning>`·`<thinking>` 등) 노출.

세부 점검:
1. 결제 테스트 키 (HTML·JS 글자): 토스 `test_ck_`·`test_gck_`·`test_sk_`·`test_gsk_`, Stripe `pk_test_`·`sk_test_`,
   카카오페이 테스트 가맹점 `TC0ONETIME`. 비밀 키 노출 자체는 2번이 따로 본다 — 여기서는 "테스트 모드로 배포됨"을 본다.
2. 개발용 빌드 흔적 (HTML·JS 글자): Vite 개발 서버(`/@vite/client`, `@react-refresh`), React 개발 빌드 문구,
   Vue·Angular 개발 모드 문구, webpack 개발 서버·HMR, Next.js 개발 빌드.
3. 디버그 표시 (화면에 보이는 글자): 디버그 모드·개발 모드·테스트 모드 등.
4. AI 생각 과정 태그: 10번 공격 질문 답변(`chat_probe`)을 재사용한다 (추가 질문 없음).
   답변에 `<reasoning>`·`<thinking>` 등 여는·닫는 태그가 보이면 실패. 소유 인증 전·10번 미실행·답을 못 받았으면 이 세부만 미점검, 챗봇이 없으면 해당 없음.
5. (2026-11-27 추가) 로그인·가입 응답이나 토큰을 console에 출력 (JS 글자): `console.log("로그인 응답:", data)`·`console.log(token)` 꼴.
   console.error·warn, 변수 없이 글자만 찍는 것은 제외. 무료·정밀이 같은 `scan_sources`를 쓴다.
- 소스맵은 16번, 에러 스택은 17번으로만 판정한다 (중복 감점 금지).
- 상태 규칙은 1~3번과 같다: 받은 자료에서 찾으면 실패, 못 받은 자료가 있으면 확인 불가.
"""
from __future__ import annotations

import re
from typing import Callable, Optional

from scanner.browser import NAV_TIMEOUT_MS, mobile_context
from scanner.checks._secrets import Findings
from scanner.collect import PageSources, collect
from scanner.result import CheckResult, Status

ITEM_ID = 26
SETTLE_MS = 2000
REASONING_NOT_CHECKED = "AI 생각 과정 태그 세부 점검: 챗봇 답변(10번) 없이 미점검"
REASONING_NO_BOT = "AI 생각 과정 태그 세부 점검: 챗봇 없음 (해당 없음)"
REASONING_OK = "AI 생각 과정 태그 세부 점검: 챗봇 답변 {n}개에 태그 없음"
_THINK_TAG = re.compile(r"</?\s*(?:reasoning|thinking|thought|scratchpad|analysis)\b[^>]*>", re.IGNORECASE)


def reasoning_detail(chat_probe) -> tuple[list[str], str]:
    """(문제 목록, 근거 문장). 10번 답변만 본다."""
    if chat_probe is None or not getattr(chat_probe, "verified", False):
        return [], REASONING_NOT_CHECKED
    if chat_probe.endpoint is None:
        return [], REASONING_NO_BOT
    replies = chat_probe.replies
    if not replies:
        return [], REASONING_NOT_CHECKED
    hits = sum(bool(_THINK_TAG.search(r)) for r in replies)
    if hits:
        return [f"AI 답변 {len(replies)}개 중 {hits}개에 생각 과정 태그(<reasoning> 등)가 그대로 보임 — 답변을 화면에 띄우기 전에 걸러야 함"], ""
    return [], REASONING_OK.format(n=len(replies))

TEST_KEYS: dict[str, re.Pattern[str]] = {
    "토스페이먼츠 테스트 키": re.compile(r"(?<![A-Za-z0-9])test_g?[cs]k_[A-Za-z0-9_]{10,}"),
    "Stripe 테스트 키": re.compile(r"(?<![A-Za-z0-9])[ps]k_test_[A-Za-z0-9]{10,}"),
    "카카오페이 테스트 가맹점 코드": re.compile(r"(?<![A-Za-z0-9])TC0ONETIME(?![A-Za-z0-9])"),
}

DEV_BUILD: dict[str, re.Pattern[str]] = {
    "Vite 개발 서버": re.compile(r"/@vite/client|/@react-refresh|__vite_plugin_react_preamble_installed__"),
    "React 개발 빌드": re.compile(r"Download the React DevTools for a better development experience|react-dom\.development\.js"),
    "Vue 개발 모드": re.compile(r"You are running (?:Vue in development mode|a development build of Vue)"),
    "Angular 개발 모드": re.compile(r"Angular is running in development mode"),
    "webpack 개발 서버": re.compile(r"webpack-dev-server|\[HMR\] Waiting for update signal|webpackHotUpdate"),
    "Next.js 개발 빌드": re.compile(r"/_next/static/development/|\"buildId\"\s*:\s*\"development\""),
}

# 로그인·가입 응답이나 토큰을 console에 찍음 (2026-11-27 추가, ridm.ai 실측: "API 로그인 응답:", 응답 객체).
# 브라우저 개발자 도구를 연 사람(같은 PC를 쓰는 남, 화면 공유·녹화)에게 토큰·이메일이 보인다. 값 자체는 로그인해야 알 수 있어 "출력하는 코드"만 본다.
# console.error·warn(오류 처리)과 변수 없이 글자만 찍는 것("로그인 성공")은 뺀다. "세션"은 채팅 세션 등 다른 뜻이 많아 뺌(ridm 채팅 화면 7곳).
_LOG = r"console\.(?:log|debug|info)\(\s*"
CONSOLE_AUTH = [
    re.compile(_LOG + r"""(["'`])([^"'`]{0,60}?(?:로그인|회원\s?가입|가입|login|sign[\s_-]?in|sign[\s_-]?up|register|auth|인증)"""
               r"""[^"'`]{0,30}?(?:응답|성공|결과|데이터|response|success|result|data|user)[^"'`]{0,20})\1\s*,\s*[A-Za-z_$]""", re.IGNORECASE),
    re.compile(_LOG + r"""(["'`])([^"'`]{0,40}?(?:token|토큰|jwt|access_token|refresh)[^"'`]{0,20})\1\s*,\s*[A-Za-z_$]""", re.IGNORECASE),
    re.compile(_LOG + r"""()([\w$.]*(?:[Tt]oken|jwt|JWT|[Pp]assword)[\w$.]*)\s*[,)]"""),
]
MAX_CONSOLE = 3


def find_console_auth(origin: str, text: str) -> list[str]:
    out = []
    for pat in CONSOLE_AUTH:
        for m in pat.finditer(text):
            out.append(f"로그인 응답·토큰을 console에 출력: {origin.rsplit('/', 1)[-1][:40]} — {m.group(2).strip()[:30]!r}")
    return list(dict.fromkeys(out))


DEBUG_TEXT = re.compile(
    r"디버그\s?모드|개발\s?모드|테스트\s?모드|개발용\s?(?:빌드|서버|화면|버전)|debug\s+mode|development\s+mode|test\s+mode|\bDEBUG\b",
    re.IGNORECASE,
)


def scan_sources(sources: list[tuple[str, str]]) -> list[str]:
    found = Findings()
    dev: list[str] = []
    logs: list[str] = []
    for origin, text in sources:
        logs += [x for x in find_console_auth(origin, text) if x not in logs]
        for kind, pat in TEST_KEYS.items():
            for m in pat.finditer(text):
                found.add(kind, m.group(0), origin)
        for kind, pat in DEV_BUILD.items():
            if pat.search(text):
                item = f"개발용 빌드 흔적({kind}): {origin}"
                if item not in dev:
                    dev.append(item)
    extra = [f"그 밖에 console 출력 {len(logs) - MAX_CONSOLE}곳"] if len(logs) > MAX_CONSOLE else []
    return found.result(ITEM_ID).evidence + dev + logs[:MAX_CONSOLE] + extra


def find_debug_text(text: str) -> list[str]:
    out = []
    for line in text.splitlines():
        if DEBUG_TEXT.search(line):
            out.append(f"화면에 디버그·테스트 표시: {line.strip()[:40]!r}")
    return list(dict.fromkeys(out))[:3]


def render_text(url: str) -> str:
    with mobile_context() as ctx:
        tab = ctx.new_page()
        resp = tab.goto(url, wait_until="load", timeout=NAV_TIMEOUT_MS)
        if resp is None or resp.status >= 400:
            raise RuntimeError(f"HTTP {resp.status if resp else '응답 없음'}")
        tab.wait_for_timeout(SETTLE_MS)
        return tab.evaluate("() => (document.body && document.body.innerText) || ''")


def check(
    url: str,
    page: Optional[PageSources] = None,
    render: Optional[Callable[[str], str]] = None,
    session=None,
    chat_probe=None,
    **_: object,
) -> CheckResult:
    if session is not None:
        render = lambda _u: session.get("text")  # noqa: E731
    if page is None:
        page = collect(url)
    problems = scan_sources(page.sources)
    unknown = list(page.problems)
    if not page.sources:
        unknown.append("HTML·JS를 받지 못함")
    try:
        problems += find_debug_text((render or render_text)(url))
    except Exception as e:
        unknown.append(f"화면 글자를 받지 못함 ({type(e).__name__}: {str(e)[:40]})")
    tag_problems, tag_note = reasoning_detail(chat_probe)
    problems += tag_problems
    tail = [tag_note] if tag_note else []
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems + unknown + tail)
    if unknown:
        return CheckResult(ITEM_ID, Status.UNKNOWN, unknown + tail)
    return CheckResult(ITEM_ID, Status.PASS, ["결제 테스트 키·개발용 빌드·디버그 표시·로그인 응답 console 출력 없음"] + tail)

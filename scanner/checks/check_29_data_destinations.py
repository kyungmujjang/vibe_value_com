"""점검 항목 29: 내 데이터가 어디로 가나 — 바깥으로 보내는 곳 목록 (2026-11-27 추가, 정밀 점검 항목, **점수 없음**).

판정(통과·실패)이 아니라 **정보**다 (`Status.INFO`). 점수 세 개 어디에도 들어가지 않는다 (`scoring.INFO_ITEMS`).
- 코드 입력: 코드에 적힌 http(s) 주소 중 네트워크 호출 줄(fetch·requests·axios·UrlFetchApp 등)에 있거나 알려진 서비스 주소인 것,
  그리고 SDK를 쓰면 주소가 코드에 없어도 그 서비스(예: `import openai` → api.openai.com).
- 배포 주소: 정밀 점검 브라우저가 30초 동안 본 요청(27번과 같은 기록) 중 다른 사이트로 간 것.
- **호스트 이름만** 보여 준다. 주소 전체는 쓰지 않는다 — 웹훅 주소에는 토큰이 들어 있다(Discord·Slack).
- 분류(AI·DB·메신저 등)는 아래 표의 알려진 호스트만, 나머지는 "기타".
- DB 접속 주소(`postgresql://…@host`)는 호스트만. 주소를 설정값(환경 변수)에서 읽으면 그 이름만 따로 적는다(어디인지는 모름).
- Supabase·Firebase SDK는 주소가 설정값이어도 서비스 이름(supabase.co·firestore.googleapis.com)으로 적는다.
- 주석 줄의 문서 링크, localhost·예약 도메인(example.com 등)은 뺀다.
쓰임: 개인정보처리방침의 "외부 전송·처리 위탁" 고지 확인 (국내 개인정보 점검 차별점). 고지 여부 판정은 하지 않는다.
"""
from __future__ import annotations

import re
from typing import Iterable, Optional
from urllib.parse import urlsplit

from scanner.code_input import CodeInput
from scanner.result import CheckResult, Status

ITEM_ID = 29
MAX_HOSTS = 12
CODE_EXT = (".py", ".ipynb", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".html", ".gs", ".sh")

# 호스트 끝부분 → 분류 (긴 것부터 맞춤)
KNOWN = {
    "api.openai.com": "AI", "api.anthropic.com": "AI", "generativelanguage.googleapis.com": "AI",
    "api.groq.com": "AI", "api.mistral.ai": "AI", "api.cohere.com": "AI", "api-inference.huggingface.co": "AI",
    "openrouter.ai": "AI", "api.perplexity.ai": "AI", "api.deepseek.com": "AI",
    "supabase.co": "DB·저장소", "firestore.googleapis.com": "DB·저장소", "firebaseio.com": "DB·저장소",
    "firebasestorage.googleapis.com": "DB·저장소", "identitytoolkit.googleapis.com": "로그인", "sheets.googleapis.com": "DB·저장소", "amazonaws.com": "DB·저장소",
    "mongodb.net": "DB·저장소", "airtable.com": "DB·저장소", "notion.com": "DB·저장소", "api.notion.com": "DB·저장소",
    "hooks.slack.com": "메신저·알림", "slack.com": "메신저·알림", "discord.com": "메신저·알림",
    "discordapp.com": "메신저·알림", "api.telegram.org": "메신저·알림", "kapi.kakao.com": "메신저·알림",
    "gmail.googleapis.com": "메일", "api.sendgrid.com": "메일", "api.resend.com": "메일",
    "google-analytics.com": "분석·광고", "googletagmanager.com": "분석·광고", "clarity.ms": "분석·광고",
    "doubleclick.net": "분석·광고", "facebook.net": "분석·광고", "hotjar.com": "분석·광고", "mixpanel.com": "분석·광고",
    "amplitude.com": "분석·광고", "posthog.com": "분석·광고", "sentry.io": "분석·광고",
    "cloudflareinsights.com": "분석·광고", "vercel-insights.com": "분석·광고", "plausible.io": "분석·광고",
    "wcs.naver.net": "분석·광고", "analytics.google.com": "분석·광고",
    "fonts.googleapis.com": "글꼴·라이브러리", "fonts.gstatic.com": "글꼴·라이브러리", "cdn.jsdelivr.net": "글꼴·라이브러리",
    "unpkg.com": "글꼴·라이브러리", "cdnjs.cloudflare.com": "글꼴·라이브러리",
    "api.tosspayments.com": "결제", "api.iamport.kr": "결제", "api.portone.io": "결제", "api.stripe.com": "결제",
    "api.github.com": "개발 서비스", "gitlab.com": "개발 서비스",
    "dapi.kakao.com": "지도·검색", "openapi.naver.com": "지도·검색", "maps.googleapis.com": "지도·검색",
}

# 주소 없이 SDK로 부르는 서비스: (패턴, 호스트)
SDKS = [
    (re.compile(r"^\s*(?:from|import)\s+openai\b|\bfrom\s+['\"]openai['\"]|require\(\s*['\"]openai['\"]", re.M), "api.openai.com"),
    (re.compile(r"^\s*(?:from|import)\s+anthropic\b|['\"]@anthropic-ai/sdk['\"]", re.M), "api.anthropic.com"),
    (re.compile(r"^\s*(?:from|import)\s+google\.(?:generativeai|genai)\b|['\"]@google/(?:genai|generative-ai)['\"]", re.M),
     "generativelanguage.googleapis.com"),
    (re.compile(r"^\s*(?:from|import)\s+slack_sdk\b|['\"]@slack/web-api['\"]", re.M), "slack.com"),
    (re.compile(r"^\s*(?:from|import)\s+(?:telegram|telebot)\b", re.M), "api.telegram.org"),
    (re.compile(r"^\s*(?:from|import)\s+discord\b|['\"]discord\.js['\"]", re.M), "discord.com"),
    (re.compile(r"^\s*(?:from|import)\s+gspread\b", re.M), "sheets.googleapis.com"),
    (re.compile(r"^\s*(?:from|import)\s+boto3\b|['\"]@aws-sdk/", re.M), "amazonaws.com"),
    (re.compile(r"\bGmailApp\.|\bMailApp\.sendEmail"), "gmail.googleapis.com"),
    (re.compile(r"['\"]@supabase/supabase-js['\"]|^\s*(?:from|import)\s+supabase\b", re.M), "supabase.co"),
    (re.compile(r"['\"]firebase/(?:app|firestore|database)['\"]|^\s*(?:from|import)\s+firebase_admin\b", re.M), "firestore.googleapis.com"),
]
# 비밀번호 등이 든 DB 접속 주소: 호스트만 (값은 3번이 따로 봄)
_DB_URL = re.compile(r"\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss)://(?:[^@\s'\"/]*@)?([A-Za-z0-9.-]+\.[A-Za-z]{2,})")
# 주소를 설정값(환경 변수)에서 읽는 바깥 요청: 이름만 보여 준다 (어디로 가는지는 이 점검으로 모름)
_ENV_DEST = re.compile(r"""(?:os\.environ(?:\.get)?\(?\[?|os\.getenv\(|process\.env\.|import\.meta\.env\.|PropertiesService[^\n]*getProperty\()\s*['"]?([A-Z][A-Z0-9_]*(?:URL|URI|ENDPOINT|WEBHOOK|HOST|API_BASE)[A-Z0-9_]*)""")

_URL = re.compile(r"https?://([A-Za-z0-9.-]+\.[A-Za-z]{2,})(?::\d+)?")
_NET_LINE = re.compile(r"\bfetch\(|\brequests\.\w+\(|\bhttpx\.|\burlopen\(|\baxios\b|\bUrlFetchApp\.|\bWebSocket\(|\bEventSource\(|"
                       r"\bcreateClient\(|\.(?:post|get|put|patch|delete|request)\(\s*['\"`]https?://|webhook|\b(?:BASE|API)_URL\b|baseURL|endpoint|api_?url", re.I)
# 맨 "url" 낱말은 뺌 (2026-11-27 맞후임: `url:"https://…"` 안내 링크 13곳을 보내는 곳으로 셈 — 누르는 링크지 데이터를 보내는 곳이 아님)
_COMMENT = re.compile(r"^\s*(?:#|//|\*|/\*|<!--)")
_RESERVED = re.compile(r"(?:^|\.)(?:localhost|example\.(?:com|org|net)|example|test|invalid|local)$", re.I)


def category(host: str) -> str:
    h = host.lower()
    for suffix in sorted(KNOWN, key=len, reverse=True):
        if h == suffix or h.endswith("." + suffix):
            return KNOWN[suffix]
    return "기타"


def hosts_in_code(sources: Iterable[tuple[str, str]]) -> dict[str, list[str]]:
    """호스트 → 파일 목록."""
    found: dict[str, list[str]] = {}

    def add(host: str, path: str):
        host = host.lower().rstrip(".")
        if _RESERVED.search(host):
            return
        files = found.setdefault(host, [])
        if path not in files:
            files.append(path)

    for path, text in sources:
        if not path.endswith(CODE_EXT):
            continue
        lines = text.splitlines()
        for i, line in enumerate(lines):
            if _COMMENT.match(line):
                continue
            near = "\n".join(lines[max(0, i - 2):i + 1])  # requests.get(\n    "https://…" 처럼 주소가 다음 줄에 오는 경우
            for m in _URL.finditer(line):
                host = m.group(1)
                if _NET_LINE.search(near) or category(host) != "기타":
                    add(host, path)
            for m in _DB_URL.finditer(line):
                add(m.group(1), path)
        for pat, host in SDKS:
            if pat.search(text):
                add(host, path)
    return found


# 내 사이트 자신의 주소 (og:image 절대 주소 등) — 바깥이 아님
_OWN_SITE_ENV = re.compile(r"^(?:VERCEL_\w*|NEXT_PUBLIC_(?:SITE|BASE|APP)_URL|PUBLIC_URL|SITE_URL|APP_URL|BASE_URL|URL|DEPLOY_\w*URL|RENDER_EXTERNAL_URL)$")


def env_destinations(sources: Iterable[tuple[str, str]]) -> list[str]:
    """주소를 설정값에서 읽는 이름들 (예: SUMMARY_API_URL). 내 사이트 자신의 주소 변수는 뺀다."""
    names: list[str] = []
    for path, text in sources:
        if path.endswith(CODE_EXT):
            for m in _ENV_DEST.finditer(text):
                if _OWN_SITE_ENV.match(m.group(1)):
                    continue
                if m.group(1) not in names:
                    names.append(m.group(1))
    return names


def _report(found: dict[str, list[str]], how: str, env_names: Iterable[str] = ()) -> CheckResult:
    env_names = list(env_names)
    env_line = [f"주소를 설정값에서 읽음 (어디인지는 설정에 따라 다름): {', '.join(env_names[:6])}"] if env_names else []
    if not found:
        return CheckResult(ITEM_ID, Status.INFO, [f"바깥으로 보내는 곳을 찾지 못함 ({how})"] + env_line)
    order = sorted(found, key=lambda h: (category(h) == "기타", category(h), h))
    lines = [f"{h} ({category(h)})" + (f" — {', '.join(found[h][:3])}" if found[h] else "") for h in order[:MAX_HOSTS]]
    if len(order) > MAX_HOSTS:
        lines.append(f"그 밖에 {len(order) - MAX_HOSTS}곳")
    return CheckResult(ITEM_ID, Status.INFO, [f"바깥 {len(order)}곳 ({how})"] + lines + env_line)


def check(code: CodeInput) -> CheckResult:
    srcs = [(p, t) for p, t in code.sources() if p.endswith(CODE_EXT)]
    if not srcs:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, ["코드 파일이 없음"])
    found = hosts_in_code(srcs)
    return _report(found, "코드에 적힌 주소·SDK 기준", [n for n in env_destinations(srcs)])


def check_url(url: str, session=None, **_: object) -> CheckResult:
    """배포 주소: 정밀 점검 브라우저의 요청 기록(27번과 같은 30초) 중 다른 사이트로 간 것."""
    if session is None:
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, ["브라우저 점검에서만 봄"])
    try:
        reqs = session.get("requests").requests
    except Exception as e:
        return CheckResult(ITEM_ID, Status.UNKNOWN, [f"요청 기록을 받지 못함 ({type(e).__name__})"])
    own = _site(urlsplit(url).hostname or "")
    found: dict[str, list[str]] = {}
    for u in reqs:
        host = (urlsplit(u).hostname or "").lower()
        if host and _site(host) != own and not _RESERVED.search(host):
            found.setdefault(host, [])
    return _report(found, "화면을 30초 열어 두는 동안 브라우저가 보낸 요청 기준")


# 배포 주소 무료판 (2026-12-07 사용자: 주소 성적표에도 카드 뒷면): 브라우저 없이, 이미 받은 첫 화면 HTML·같은 사이트 JS만 읽음 (요청 추가 없음).
# 묶인 JS는 한 줄이 길어 "네트워크 줄" 기준을 못 씀 → 주소를 직접 부르는 꼴(fetch("https://…") 등)과 알려진 서비스 주소만.
_TAG_SRC = re.compile(r"""<(?:script|iframe)\b[^>]*\bsrc\s*=\s*["']?(https?:)?//([A-Za-z0-9.-]+\.[A-Za-z]{2,})""", re.I)
_LINK_TAG = re.compile(r"<link\b[^>]*>", re.I)
_LINK_REL = re.compile(r"""\brel\s*=\s*["']?[^"'>]*\b(?:stylesheet|preconnect|dns-prefetch)\b""", re.I)
_LINK_HREF = re.compile(r"""\bhref\s*=\s*["']?(?:https?:)?//([A-Za-z0-9.-]+\.[A-Za-z]{2,})""", re.I)
_FORM_ACTION = re.compile(r"""<form\b[^>]*\baction\s*=\s*["']?https?://([A-Za-z0-9.-]+\.[A-Za-z]{2,})""", re.I)
_CALL_URL = re.compile(r"""(?:\bfetch|\baxios(?:\.\w+)?|\bWebSocket|\bEventSource|\bsendBeacon|\.(?:post|get|put|patch|request))\(\s*["'`](?:https?|wss?)://([A-Za-z0-9.-]+\.[A-Za-z]{2,})"""
                       r"""|\bbaseURL\s*[:=]\s*["'`]https?://([A-Za-z0-9.-]+\.[A-Za-z]{2,})""")
_ANY_URL = re.compile(r"""(?:https?|wss?)://([A-Za-z0-9.-]+\.[A-Za-z]{2,})""")
_LINK_BEFORE = re.compile(r"""\bhref\s*[:=]\s*\{?\s*["'`]?$""", re.I)  # 누르는 링크(href)는 보내는 곳이 아님
_A_TAG = re.compile(r"<a\b[^>]*>", re.I)
# SDK 묶음 안에 "https://" 없이 호스트만 적힌 곳 (Firebase: host:"firestore.googleapis.com")
_BARE_SDK_HOST = re.compile(r"""["'`]((?:firestore|firebasestorage|identitytoolkit)\.googleapis\.com)["'`]""")


def hosts_in_page(page_url: str, sources: Iterable[tuple[str, str]]) -> list[str]:
    """첫 화면 HTML·같은 사이트 JS에서 다른 사이트로 가는 호스트 (판정 없음, 호스트만)."""
    own = _site(urlsplit(page_url).hostname or "")
    found: list[str] = []

    def add(host: str):
        h = host.lower().rstrip(".")
        if h and _site(h) != own and not _RESERVED.search(h) and h not in found:
            found.append(h)

    for src_url, text in sources:
        is_html = src_url == page_url or "<html" in text[:2000].lower()
        if is_html:
            for m in _TAG_SRC.finditer(text):
                add(m.group(2))
            for tag in _LINK_TAG.findall(text):
                if _LINK_REL.search(tag):
                    for m in _LINK_HREF.finditer(tag):
                        add(m.group(1))
            for m in _FORM_ACTION.finditer(text):
                add(m.group(1))
            text = _A_TAG.sub(" ", text)  # 화면 속 링크 주소는 뺌
        for m in _BARE_SDK_HOST.finditer(text):
            add(m.group(1))
        for m in _CALL_URL.finditer(text):
            add(m.group(1) or m.group(2))
        for m in _ANY_URL.finditer(text):
            host = m.group(1)
            if category(host) != "기타" and not _LINK_BEFORE.search(text[max(0, m.start() - 12):m.start()]):
                add(host)
    return found


def _site(host: str) -> str:
    """같은 사이트 판단용: 뒤 두 마디 (vercel.app·workers.dev 같은 공용 도메인은 세 마디)."""
    parts = host.lower().split(".")
    shared = {"vercel.app", "workers.dev", "pages.dev", "netlify.app", "github.io", "streamlit.app", "web.app", "firebaseapp.com"}
    n = 3 if ".".join(parts[-2:]) in shared else 2
    return ".".join(parts[-n:])


def destinations(result: Optional[CheckResult]) -> list[str]:
    """리포트용: 호스트 줄만 (첫 줄 요약 빼고)."""
    return list(result.evidence[1:]) if result and result.status is Status.INFO and len(result.evidence) > 1 else []

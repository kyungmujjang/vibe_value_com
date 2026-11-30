"""결과 표시: 총점 없이 경보 + 등급 묶음 (2026-11-29 재결정, CLAUDE.md "결과 표시").

- 경보(지금 고칠 것): 반쯤 열린 구멍은 없으므로 등급 대신 경보. 경보가 속한 묶음은 F.
- 등급 묶음: 칸(필수·보너스). 필수 전부 = A, 보너스까지 = S, 필수 1~2개 빠짐 = B, 3개 이상 = C, 경보 = F.
  필수 칸 중 확인 못 한 칸이 있으면(빠진 칸이 없을 때) 등급을 내지 않는다 (None, "확인 불가"). 빠진 칸이 있으면 아는 만큼으로 매김.
- 웹 기본 보안만 단계식: F https 없음 / C https만 / B +http 넘김 / A +HSTS 6개월 이상 + 끼워 넣기 방지·nosniff 중 하나
  / S +둘 다 + CSP 또는 preload. 플랫폼 기본값(Vercel preload 등)도 인정 (사용자 결정).
- 총점·총합 등급은 만들지 않는다.
"""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Optional
from urllib.parse import urljoin, urlsplit, urlunsplit

HALF_YEAR = 15_552_000  # 초 (180일)


@dataclass
class Cell:
    name: str
    ok: Optional[bool]          # None = 확인 못 함
    bonus: bool = False


@dataclass
class Group:
    key: str
    name: str
    grade: Optional[str]        # S·A·B·C·F, None = 확인 불가
    cells: list[Cell] = field(default_factory=list)
    note: str = ""              # 한 줄 (빠진 것·해당 없음 등). 설명 문장 아님

    def as_dict(self) -> dict:
        return asdict(self)


def grade_cells(cells: list[Cell], alarm: bool = False) -> Optional[str]:
    if alarm:
        return "F"
    req = [c for c in cells if not c.bonus]
    missing = sum(1 for c in req if c.ok is False)
    if missing >= 3:
        return "C"
    if missing:
        return "B"
    if any(c.ok is None for c in req):
        return None
    bonus = [c for c in cells if c.bonus]
    return "S" if bonus and all(c.ok is True for c in bonus) else "A"


def missing_note(cells: list[Cell]) -> str:
    miss = [c.name for c in cells if c.ok is False and not c.bonus]
    return " · ".join(miss) + " 빠짐" if miss else ""


# ---------- 웹 기본 보안 (주소) ----------

_MAX_AGE = re.compile(r"max-age\s*=\s*\"?(\d+)", re.IGNORECASE)
_CSP_REAL = re.compile(r"(?:^|;)\s*(?:default|script)-src\b", re.IGNORECASE)


def _with_scheme(url: str, scheme: str) -> str:
    p = urlsplit(url)
    return urlunsplit((scheme, p.netloc, p.path or "/", p.query, ""))


def web_facts(url: str, request) -> dict:
    """https 첫 화면 응답 헤더 + http 주소가 https로 넘기는지. 요청 2번 (읽기만)."""
    from scanner.checks.check_15_security_headers import frame_protection
    from scanner.http import get_same_site

    facts: dict = {"https": None, "redirect": None}
    try:
        r = get_same_site(_with_scheme(url, "https"), request)
        if r.status < 400:
            hsts = r.header("strict-transport-security")
            m = _MAX_AGE.search(hsts)
            facts.update(https=True, hsts_age=int(m.group(1)) if m else 0, preload="preload" in hsts.lower(),
                         frame=frame_protection(r) is not None,
                         nosniff=r.header("x-content-type-options").strip().lower() == "nosniff",
                         csp=bool(_CSP_REAL.search(r.header("content-security-policy"))))
    except Exception:
        pass
    try:
        h = request(_with_scheme(url, "http"))
        if h.status in (301, 302, 307, 308):
            t = urlsplit(urljoin(_with_scheme(url, "http"), h.header("location")))
            facts["redirect"] = t.scheme == "https" and t.hostname == urlsplit(url).hostname
        else:
            facts["redirect"] = False
            if facts["https"] is None:
                facts["https"] = False
    except Exception:
        if facts["https"]:
            facts["redirect"] = True  # http 통로가 아예 안 열림 = 암호화 안 된 접속이 없음 (14번과 같은 판단)
    return facts


def web_basic(f: dict) -> Group:
    https, redirect = f.get("https"), f.get("redirect")
    six = f.get("hsts_age", 0) >= HALF_YEAR
    frame, nosniff = bool(f.get("frame")), bool(f.get("nosniff"))
    extra = bool(f.get("csp")) or bool(f.get("preload"))
    cells = [Cell("https", https), Cell("http 넘김", redirect), Cell("HSTS 6개월+", six if https else None),
             Cell("끼워 넣기 방지", frame if https else None), Cell("nosniff", nosniff if https else None),
             Cell("CSP·preload", extra if https else None, bonus=True)]
    if https is None:
        return Group("web", "웹 기본 보안", None, cells, "응답 없음")
    if https is False:
        g = "F"
    elif redirect is False:
        g = "C"
    elif not (six and (frame or nosniff)):
        g = "B" if redirect else None
    elif frame and nosniff and extra:
        g = "S" if redirect else None
    else:
        g = "A" if redirect else None
    miss = [n for n, ok in (("http 넘김", redirect is not False), ("HSTS", six), ("끼워 넣기 방지", frame), ("nosniff", nosniff)) if not ok]
    return Group("web", "웹 기본 보안", g, cells, " · ".join(miss) + " 빠짐" if miss and https else "")


# ---------- 처리방침 (주소, 무료는 정적 페이지만) ----------

_POLICY_LINK = re.compile(r"""href=["']([^"']+)["'][^>]*>\s*(?:<[^>]+>\s*)*[^<]*(?:개인\s*정보\s*처리\s*방침|privacy)""", re.IGNORECASE)
_POLICY_PATH = re.compile(r"""["']((?:\.?/)?(?:privacy(?:-policy)?|policy/privacy|policies/privacy)(?:\.html)?)["']""", re.IGNORECASE)
POLICY_CELLS = {
    # 날짜가 붙어 있어야 인정 ("시행일은 오픈 전에 정해요" 같은 초안은 빼기 — vibecode 실측)
    "시행일": re.compile(r"(?:시행|공고|적용)\s*(?:일(?:자)?)?\s*[:：]?\s*\d{4}\s*[.년/-]|\d{4}\s*[.년/-]\s*\d{1,2}\s*[.월/-]\s*\d{1,2}\s*일?\s*(?:부터\s*)?(?:시행|적용)|effective\s*(?:date)?\s*[:：]?\s*\w", re.I),
    "수집 항목": re.compile(r"수집\s*(?:하는|항목|하여|합니다)|처리\s*하는\s*개인\s*정보|개인정보\s*(?:의\s*)?항목", re.I),
    "보유 기간": re.compile(r"보유\s*(?:및\s*이용\s*)?기간|보관\s*기간|파기", re.I),
    "문의처": re.compile(r"보호\s*책임자|담당\s*부서|문의\s*처|문의\s*[:：]|[\w.+-]+@[\w-]+\.[\w.]+", re.I),
}
POLICY_BONUS = ("국외 이전·위탁", re.compile(r"국외\s*이전|처리\s*위탁|위탁", re.I))
MIN_TEXT = 150  # 글자가 이보다 적거나 "개인정보" 글자가 없으면 JS로 그리는 껍데기로 보고 판정하지 않음 (정답지 10호 처리방침 1.1KB도 읽혀야 함)


def _visible_text(html: str) -> str:
    t = re.sub(r"(?is)<(script|style|noscript)\b.*?</\1>", " ", html)
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t)).strip()


def find_policy_link(url: str, sources: list[tuple[str, str]]) -> Optional[str]:
    html = dict(sources).get(url, "")
    m = _POLICY_LINK.search(html) or _POLICY_PATH.search(html)
    if not m:
        return None
    if m.group(1).startswith("#"):  # 같은 화면 안 처리방침 (숨긴 대화 상자 등, eoltype 실측) → 그 부분만 읽음
        return m.group(1)
    link = urljoin(url, m.group(1))
    return link if urlsplit(link).netloc == urlsplit(url).netloc else None


def _section_by_id(html: str, frag: str) -> str:
    """id가 같은 요소의 안쪽 HTML (같은 이름 태그의 열고 닫힘을 세어 끝을 찾음). 못 찾으면 빈 글자."""
    m = re.search(r"""<(\w+)\b[^>]*\bid=["']%s["'][^>]*>""" % re.escape(frag), html)
    if not m:
        return ""
    tag, depth = m.group(1), 1
    for t in re.finditer(r"<(/?)%s\b[^>]*>" % tag, html[m.end():], re.I):
        depth += -1 if t.group(1) else 1
        if depth == 0:
            return html[m.end(): m.end() + t.start()]
    return html[m.end():]


def policy_group(url: str, sources: list[tuple[str, str]], fetch) -> Group:
    """첫 화면에서 처리방침 링크(같은 사이트) → GET 1번. 못 찾거나 JS 껍데기면 '없음'이 아니라 등급 없음(정밀 점검에서)."""
    later = Group("policy", "처리방침", None, [], "정밀 점검에서")
    link = find_policy_link(url, sources)
    if not link:
        return later
    try:
        text = _visible_text(_section_by_id(dict(sources).get(url, ""), link[1:]) if link.startswith("#") else fetch(link))
    except Exception:
        return later
    if len(text) < MIN_TEXT or not re.search(r"개인\s*정보|privacy", text, re.I):
        return later
    cells = [Cell(n, bool(p.search(text))) for n, p in POLICY_CELLS.items()]
    if sum(c.ok for c in cells) < 2 and len(text) < 1500:  # 제목만 있는 짧은 페이지 = JS로 내용을 그리는 껍데기 (jaram 실측) → 판정 안 함
        return later
    cells.append(Cell(POLICY_BONUS[0], bool(POLICY_BONUS[1].search(text)), bonus=True))
    return Group("policy", "처리방침", grade_cells(cells), cells, missing_note(cells))


# ---------- 코드 ----------

_READS_ENV = re.compile(r"os\.environ|os\.getenv|getenv\(|process\.env|import\.meta\.env|st\.secrets|PropertiesService|dotenv|load_dotenv")


_GITIGNORE_ENV = re.compile(r"(?m)^\s*/?\.env\b")
ENV_EXAMPLES = (".env.example", ".env.sample", ".env.template")


def secrets_group(code, alarm: bool) -> Group:
    files = {f.path for f in code.files}
    texts = [f.text for f in code.files]
    gitignore = next((f.text for f in code.files if f.path.rsplit("/", 1)[-1] == ".gitignore"), None)
    complete = getattr(code, "complete", False)
    reads_env = any(_READS_ENV.search(t) for t in texts)
    # 환경 변수를 안 읽는 코드(비밀값을 안 씀)는 "환경 변수로 읽음"·".env.example" 칸이 해당 없음 → 칸을 두지 않음
    # (2026-11-29 등급 평가 세트: 키 없는 정답지 6곳이 이 칸 때문에 B로 나왔음)
    cells = [Cell("키 노출 없음", not alarm)] + ([Cell("환경 변수로 읽음", True)] if reads_env else [])
    if complete:  # 붙여넣기(일부 파일)는 .gitignore·.env.example이 없다고 단정 못 하므로 칸을 두지 않음 → 최고 A
        cells.append(Cell(".gitignore에 .env", bool(_GITIGNORE_ENV.search(gitignore)) if gitignore is not None else False))
        if reads_env:
            cells.append(Cell(".env.example", any(p.rsplit("/", 1)[-1] in ENV_EXAMPLES for p in files),
                              bonus=True))
    return Group("secrets", "비밀값 관리", grade_cells(cells, alarm), cells, "키 노출" if alarm else missing_note(cells))


def _ok(status) -> Optional[bool]:
    from scanner.result import Status
    if status is None or status in (Status.UNKNOWN, Status.NOT_CHECKED):
        return None
    if status is Status.NOT_APPLICABLE:
        return True
    return status is Status.PASS


def stability_group(status: dict) -> Group:
    """실행 안정성 = 30 에러 처리 + 13 버전 고정 + 21 다른 PC 실행 (+ 보너스 20 README)."""
    cells = [Cell("에러 처리", _ok(status.get(30))), Cell("버전 고정", _ok(status.get(13))),
             Cell("다른 PC 실행", _ok(status.get(21))), Cell("README 실행법", _ok(status.get(20)), bonus=True)]
    return Group("stability", "실행 안정성", grade_cells(cells), cells, missing_note(cells))


def ai_cost_group(status) -> Optional[Group]:
    """무료는 '제한 단서 0개'(5번 실패)만 F. 단서가 있으면 등급 없이 정밀 점검에서, AI 호출 없음이면 묶음을 안 보임."""
    from scanner.result import Status
    if status is None or status is Status.NOT_APPLICABLE:
        return None
    if status is Status.FAIL:
        return Group("ai_cost", "AI 비용", "F", [Cell("제한 단서", False)], "제한 0개")
    return Group("ai_cost", "AI 비용", None, [], "정밀 점검에서")


def business_group(status) -> Optional[Group]:
    from scanner.result import Status
    if status is None or status is Status.NOT_APPLICABLE:
        return Group("business", "사업자 정보", None, [], "결제 없음")
    if status is Status.FAIL:
        return Group("business", "사업자 정보", "F", [Cell("사업자등록번호", False)], "사업자등록번호 없음")
    if status is Status.PASS:
        return Group("business", "사업자 정보", "A", [Cell("사업자등록번호", True)], "")
    return Group("business", "사업자 정보", None, [], "확인 불가")

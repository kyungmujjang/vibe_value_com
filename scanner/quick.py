"""무료 빠른 점검 (2026-11-26 결정): 몇 초 안에, LLM 토큰 0, 같은 입력이면 같은 결과.

**2026-11-29 재결정: 총점 없음 → 경보 + 등급 묶음** (`scanner.grades`, CLAUDE.md "결과 표시"). 아래 점수 설명은 옛 기록.
  결과 = alarms(지금 고칠 것) · grades(등급 묶음) · others(됨/안 됨) · polish(다듬기). 23번 무료판(viewport 태그)과 26번 console 세부는 뺌,
  20번(README)은 zip이면 실행 안정성의 보너스 칸으로 봄, 처리방침은 첫 화면 링크의 정적 페이지가 읽힐 때만 등급.

**2026-11-27 재결정 (두 번째: 10가지 → 17가지, 아래 `FREE_ITEMS` 설명).** 처음 결정: "바이브 코딩할 때 놓치기 쉬운 10가지" (`FREE_ITEMS`, 홍보 순서). 유료는 여기에 20가지를 더 본다(10+20). 같은 날 17가지 → 31번 더해 18가지 (정밀은 13가지 더).
  1·2·3 키 노출, 4 키가 든 .env, 5 AI 비용 제한 없음, 11 확인 없는 삭제, 30 에러 삼키기, 19 내 개인정보, 24 제목·미리보기, 23 모바일.
  코드 입력은 1·2·3·4·5·11·19·30 + 화면 HTML 파일이 있으면 23·24(글자만), 배포 주소는 1·2·3·23·24.
  전에 무료였던 8·13·21(코드), 14·15·17·25·26(주소)은 유료로 옮김 — 15번(헤더)은 거의 모든 앱이 실패해 무료 점수를 좌우했음.
  아래 2026-11-26 설명 중 항목 목록은 이 결정으로 대체된다 (5·11·23 가벼운 기준과 점수 식은 그대로).

- 유료 정밀 점검(`scanner.url_scan`·`scanner.code_checks` + LLM)과 **같은 규칙의 일부만** 쓴다 → 빠른 점검에서 찾은 문제는 정밀 점검에서도 찾는다.
- 배포 주소(웹앱): 브라우저 없이 HTML·JS·응답 헤더만. 1·2·3(키), 14(HTTPS), 15(헤더), 17(없는 경로 오류 노출, 탐색 입력 없음),
  24(제목·미리보기), 26(결제 테스트 키·개발 빌드 글자). 요청은 병렬, 전체 `URL_DEADLINE`초 마감.
  마감까지 못 받은 것은 그 항목만 확인 불가. 화면이 실행 중에 불러오는 JS는 못 본다(정밀 점검은 브라우저로 봄).
- 코드(zip 또는 파일 한 장): 글자 규칙만 — 1·2·3·5·8·11·19·21, zip이면 13도. 20·22(README·LICENSE)는 무료에서 뺌. 12번(패키지 저장소 조회)은 외부 요청이라 뺀다.
- 5·11번 (보통은 유료 LLM 판정) — **규칙으로 확실한 실패만** 무료로 판정하고, 애매하면 미점검(정밀 점검으로):
  5 = AI 호출이 있는데 응답 토큰 상한·입력 길이 자르기·호출 횟수 제한 단서가 코드 어디에도 없음 → 실패. 단서가 하나라도 있으면 미점검. AI 호출 없음 → 해당 없음.
  11 = 폴더 통째 삭제(rmtree·rm -rf·recursive: true)나 반복문으로 파일을 한꺼번에 지우는데, 그 파일에 확인 단서(input(·confirm(·"정말"·y/n 등)가 없음 → 실패.
       하나만 지우는 os.remove·목록 덮어쓰기·splice 같은 애매한 것은 미점검 (임시 파일 정리·게임 화면 효과를 실패로 잡지 않게). 삭제 코드 없음 → 통과.
- 배포 주소의 가벼운 기준 (정밀 점검이 같은 문제를 반드시 찾는 방향으로만 좁힘):
  23 = 첫 화면 HTML에 viewport 태그가 있는가 (가로 넘침은 정밀 점검),
  25 = 첫 화면 HTML 글자에 미완성 표시(Lorem ipsum·Coming soon 등)가 있는가. 글자가 JS로 그려지는 앱은 미점검.
- **무료 점수 (2026-11-26 결정): 0~100, 랜덤 없음.** 심각도 가중치(치명 4·높음 3·중간 2·낮음 1)로 통과 비율을 내고,
  치명 실패 1개마다 ×0.6, 해당 없음 1개마다 −1(최대 5). 같은 입력이면 늘 같은 점수, 무엇을 고쳐도 점수는 오른다.
- 결과는 자세하지 않게: 점수 3개(빠른 점검 범위 안) + 점검 범위 + 문제 분야·개수. **키 노출(1~3번)만 위치(가린 값)와 재발급 안내까지** (안전 예외).
"""
from __future__ import annotations

import re
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

from scanner.checks import (
    check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys, check_04_secret_files, check_19_personal_info_in_code,
    check_08_excess_permissions, check_13_lockfile, check_14_https, check_15_security_headers, check_17_error_leak,
    check_21_portability, check_23_mobile, check_24_title_og, check_26_dev_settings, check_30_swallowed_errors,
    check_31_business_info, check_20_readme, check_29_data_destinations,
)
from scanner import grades
from scanner.checks._code_patterns import html_entry, self_contained_html
from scanner.checks._secrets import run_on_url
from scanner.code_input import CodeInput
from scanner.collect import PageSources, collect_static, default_fetch
from scanner.http import default_request
from scanner.result import CheckResult, Status

URL_DEADLINE = 9.0   # 초. "10초 안" 목표에서 응답 만들 여유를 남김
REQUEST_TIMEOUT = 4.0
# 무료 항목 (2026-11-27 두 번째 결정: "변별력 있게 무료를 더"). 10가지 → 17가지 (18가지 중 25번은 아래 이유로 뺌).
# 실제 웹 사례 7개 실측: 10가지면 6곳이 100점 → 14·15·17·26(주소)을 넣자 헤더 없는 4곳이 93점, 있는 2곳 100점으로 갈림.
# 코드는 8·13·21을 더함. 20·22(README·LICENSE)는 모든 코드 사례를 고르게 깎기만 해서(변별 없음) 계속 뺌.
# 25번(미완성 흔적)은 뺌: HTML 원문엔 숨은 영역의 "준비 중" 예고까지 들어 있어 화면 글자만 보는 정밀 점검이 통과시킨 것을
# 무료가 실패로 잡음(eoltype 실측) → "무료에서 찾은 문제는 유료에서도 찾는다" 원칙 위반. → 17가지 (+31번 = 18가지).
# 같은 날 31번(결제는 받는데 사업자 정보 표시 없음)을 더해 18가지. 26번에는 로그인 응답 console 출력 세부를 더함 (실제 웹 사례에서 나온 두 후보, 사용자 결정).
FREE_ITEMS = (1, 2, 3, 4, 5, 9, 11, 17, 14, 15, 30, 13, 21, 20, 8, 19, 31, 24, 26, 29)  # 2026-11-29: 23 뺌, 20 더함(zip일 때 보너스 칸)
# 2026-12-01 사용자: API 없이 되는 것은 무료에 — 9(확실한 꼴만)·4(zip의 git 기록)·29(보내는 곳, 판정 없음)·23(주소, 웹의 첫 화면 사진 브라우저에서)
# 화면 문구는 짧은 "~음/~됨" 꼴 (2026-11-27 사용자: 사이트 곳곳의 "~해요" 설명 싫음)
FREE_TITLES = {
    1: "AI 키가 코드에 그대로 박혀 있음", 2: "결제·로그인 비밀 키가 화면에 내려감",
    3: "DB 관리자 키로 누구나 DB를 열 수 있음", 4: "키가 든 .env 파일을 같이 올림",
    5: "AI 호출에 비용 제한 없음", 9: "입력값으로 쿼리·명령을 조립함", 11: "확인 없이 파일·데이터를 지움", 30: "에러가 나도 조용히 넘어감",
    19: "내 이메일·전화번호·PC 이름이 코드에 남아 있음", 15: "다른 사이트가 내 화면을 몰래 끼워 넣을 수 있음",
    14: "https가 아닌 주소로도 열림", 17: "에러 화면에 서버 내부가 보임", 26: "결제 테스트 키·개발용 설정·로그인 응답 출력이 남아 있음",
    31: "결제는 받는데 사업자 정보 표시 없음",
    24: "링크 공유 때 제목·미리보기 안 뜸", 23: "휴대폰에서 화면이 깨짐",
    8: "필요 이상으로 넓은 권한 요청", 13: "라이브러리 버전 고정 안 됨", 21: "다른 컴퓨터에서 실행 안 됨",
    20: "README·실행 방법 없음", 29: "데이터 보내는 곳",
}
QUICK_URL_ITEMS = (1, 2, 3, 14, 15, 17, 24, 26, 31)
QUICK_CODE_ITEMS = (1, 2, 3, 4, 5, 8, 9, 11, 13, 19, 20, 21, 29, 30, 31, 24)      # 13·20은 zip(프로젝트 전체)일 때만, 24는 화면 HTML이 있을 때만
assert set(QUICK_URL_ITEMS) | set(QUICK_CODE_ITEMS) == set(FREE_ITEMS) <= set(FREE_TITLES)
# 결과 화면 (2026-11-29): 경보 = 반쯤 열린 구멍이 없는 것. 이름은 짧게
ALARM_ITEMS = (1, 2, 3, 4, 5, 9, 11, 17)
ALARM_TITLES = {1: "AI·개발 서비스 키 노출", 2: "결제·로그인 비밀 키 노출", 3: "DB 관리자 키 노출", 4: "키가 든 .env·git 기록",
                5: "AI 비용 제한 없음", 9: "입력값이 쿼리·명령으로 실행됨", 11: "확인 없이 삭제", 17: "에러 화면에 서버 내부 정보"}
OTHER_TITLES = {8: "넓은 권한", 19: "내 개인정보"}
POLISH_TITLES = {24: "공유 미리보기", 26: "배포 마무리"}
SENDS_MAX = 12
BACK_ALARMS = (9,)  # 카드 뒷면에 보이는 경보 (2026-12-01 사용자: 9번 인젝션은 뒷면, 데이터 보내는 곳과 함께)
KEY_ITEMS = (1, 2, 3, 4)  # 키 노출·.env 파일: 경보 이름에 "재발급"만 붙임 (2026-11-29, 위치는 유료에서)

# CLAUDE.md 점검 항목 표의 "묶음"
GROUP = {**{i: "비밀값·비용" for i in (1, 2, 3, 4, 5)}, **{i: "데이터·권한" for i in (6, 7, 8, 9, 10)},
         **{i: "안전한 실행" for i in (11, 12, 13)}, **{i: "웹 배포" for i in (14, 15, 16, 17)},
         **{i: "개인정보·법" for i in (18, 19)}, **{i: "공유 준비" for i in (20, 21, 22, 23, 24)},
         25: "완성도", 26: "배포·운영", 27: "성능·비용", 28: "사용성", 30: "안전한 실행", 31: "개인정보·법"}


class _Deadline:
    def __init__(self, seconds: float):
        self.end = time.monotonic() + seconds

    def left(self) -> float:
        return self.end - time.monotonic()

    def timeout(self) -> float:
        left = self.left()
        if left < 0.5:
            raise TimeoutError("빠른 점검 시간 안에 받지 못함")
        return min(REQUEST_TIMEOUT, left)


def _safe(item_id: int, fn) -> CheckResult:
    try:
        return fn()
    except Exception as e:  # 시간 초과·연결 실패는 그 항목만 확인 불가
        return CheckResult(item_id, Status.UNKNOWN, [f"빠른 점검 중 받지 못함 ({type(e).__name__})"])


def _check_26(page: PageSources) -> CheckResult:
    if not page.sources:
        return CheckResult(26, Status.UNKNOWN, list(page.problems) or ["HTML·JS를 받지 못함"])
    problems = check_26_dev_settings.scan_sources(page.sources)
    if problems:
        return CheckResult(26, Status.FAIL, problems)
    if page.problems:  # 일부 파일을 못 받았으면 "없음"이라고 단정하지 않는다
        return CheckResult(26, Status.UNKNOWN, list(page.problems))
    return CheckResult(26, Status.PASS, ["결제 테스트 키·개발용 빌드·로그인 응답 console 출력 없음 (화면 디버그 표시는 정밀 점검에서)"])


def url_results(url: str, deadline: float = URL_DEADLINE, fetch=None, request=None) -> list[CheckResult]:
    return _url_all(url, deadline, fetch, request)[0]


def _url_all(url: str, deadline: float = URL_DEADLINE, fetch=None, request=None, sends: Optional[list] = None) -> tuple[list[CheckResult], list[grades.Group]]:
    """sends(목록)를 주면 데이터 보내는 곳 호스트를 채움 (2026-12-07, 카드 뒷면)."""
    dl = _Deadline(deadline)
    given_fetch, given_request = fetch, request  # 테스트용 가짜 함수 (없으면 실제 요청)

    def fetch(u):  # noqa: F811  마감이 지났으면 요청 전에 TimeoutError
        t = dl.timeout()
        return given_fetch(u) if given_fetch else default_fetch(u, timeout=t)

    def request(u):  # noqa: F811
        t = dl.timeout()
        return given_request(u) if given_request else default_request(u, timeout=t)

    with ThreadPoolExecutor(max_workers=4) as ex:
        f14 = ex.submit(_safe, 14, lambda: check_14_https.check(url, request=request))
        f15 = ex.submit(_safe, 15, lambda: check_15_security_headers.check(url, request=request))
        f17 = ex.submit(_safe, 17, lambda: check_17_error_leak.check(url, request=request))  # 증표 없음 → 탐색 입력 없음, 없는 주소 2개만
        fweb = ex.submit(lambda: grades.web_facts(url, request))                        # https·http 첫 화면 2번 (JS 받기 전에 시작)
        try:
            page = collect_static(url, fetch)
        except Exception as e:
            page = PageSources(url)
            page.problems.append(f"첫 화면을 받지 못함 ({type(e).__name__})")
        f24 = ex.submit(_safe, 24, lambda: check_24_title_og.check(url, request=request, page=page))
        out = [_safe(m.ITEM_ID, lambda m=m: run_on_url(m.ITEM_ID, m.scan_texts, url, page=page))
               for m in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys)]
        f31 = ex.submit(_safe, 31, lambda: check_31_business_info.check(url, page=page, fetch=fetch))  # 약관·회사 페이지 GET 최대 4번
        # 처리방침 묶음은 무료 성적표에서 뺌 (2026-12-01 사용자 결정, grades.policy_group은 정밀용으로 남김)
        out += [f14.result(), f15.result(), f17.result(), f24.result(), _check_26(page), f31.result()]
        if sends is not None:
            try:
                sends.extend(check_29_data_destinations.hosts_in_page(url, page.sources))
            except Exception:
                pass
        byid = {r.item_id: r for r in out}
        extra = [grades.exposure_group(byid), grades.finish_group(byid, dict(page.sources).get(url, ""))]
        try:
            extra.append(grades.web_basic(fweb.result()))
        except Exception:
            extra.append(grades.Group("web", "웹 기본 보안", None, [], "확인 불가"))
    return out, extra


_LIMIT_HINT = re.compile(
    r"(?i)max_?(?:output_|completion_)?tokens|maxOutputTokens|max_new_tokens|rate.?limit|limiter|cool.?down|throttle|debounce"
    r"|\bDAILY_LIMIT\b|\bMAX_\w*(?:CALL|REQUEST|QUESTION|CHAR|LEN)\w*|\.slice\(|\[:\s*[\w.]+\s*\]|substring\(|maxlength"
    r"|\blen\([^)]*\)\s*[<>]|\.length\s*[<>]")
_BULK_DELETE = re.compile(
    r"shutil\.rmtree\s*\(|\brm\s+-[a-z]*r[a-z]*f|\brm\s+-[a-z]*f[a-z]*r|\brmSync\s*\([^)]*recursive\s*:\s*true"
    r"|\bfs\.(?:promises\.)?rm\s*\([^)]*recursive\s*:\s*true|\bRemove-Item\b[^\n]*-Recurse")
_LOOP_DELETE = re.compile(
    r"(?m)^[ \t]*(?:for|async\s+for)\b[^\n]*(?:listdir|glob|iterdir|walk|readdirSync|readdir)[^\n]*\n"
    r"(?:[ \t]+[^\n]*\n){0,3}?[ \t]+[^\n]*(?:os\.remove|os\.unlink|\.unlink\(|unlinkSync|fs\.unlink)")
_CONFIRM_HINT = re.compile(r"(?i)\binput\s*\(|\bconfirm\s*\(|정말|확인|\by/n\b|\[y/N\]|are you sure|send2trash|휴지통|trash"
                           r"|ui\.alert\s*\(|msgBox\s*\(|ButtonSet\.YES_NO")  # 앱스 스크립트 확인 대화 상자
_CODE_EXT = (".py", ".ipynb", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".vue", ".svelte", ".html", ".gs", ".sh", ".ps1")


def _code_sources(code: CodeInput) -> list[tuple[str, str]]:
    return [(p, t) for p, t in code.sources() if p.endswith(_CODE_EXT)]


def _check_05_lite(code: CodeInput) -> CheckResult:
    from scanner.llm.snippets import LOCATORS

    srcs = _code_sources(code)
    calls = [p for p, t in srcs if any(pat.search(t) for pat in LOCATORS[5])]
    if not calls:
        return CheckResult(5, Status.NOT_APPLICABLE, ["AI API 호출 코드 없음"])
    if any(_LIMIT_HINT.search(t) for _, t in srcs):
        return CheckResult(5, Status.NOT_CHECKED, ["비용 제한 단서가 있어 충분한지는 정밀 점검에서 판정"])
    if not (code.complete or self_contained_html(code.sources())):  # 일부만 올렸으면 다른 파일에도 없다고 단정하지 않는다
        return CheckResult(5, Status.NOT_CHECKED, ["붙여 넣은 파일에 비용 제한이 없음 — 다른 파일까지는 정밀 점검에서"])
    return CheckResult(5, Status.FAIL, [f"AI를 부르는데({', '.join(calls[:3])}) 응답 길이·입력 길이·호출 횟수 제한이 코드 어디에도 없음"])


_RM_TARGET = re.compile(r"(?:shutil\.rmtree|\brmSync|\bfs\.(?:promises\.)?rm)\s*\(\s*([\w.$\[\]\"'/ -]+?)\s*[,)]")
_MKDIR = re.compile(r"(?:mkdirSync|\bfs\.(?:promises\.)?mkdir|os\.makedirs|\.mkdir)\s*\(\s*([^,)]*)")


def _only_regenerates(text: str) -> bool:
    """폴더를 통째로 지운 뒤 같은 파일에서 그 폴더를 다시 만드는 것뿐인가 (빌드·내려받기 도구가 자기 결과 폴더를 새로 만드는 꼴).
    2026-11-27 맞후임 tools/vendor_fonts.js: `fs.rmSync(OUT, …); fs.mkdirSync(path.join(OUT, "files"), …)` — 사용자 데이터가 아님."""
    if _LOOP_DELETE.search(text) or re.search(r"\brm\s+-[a-z]*r|Remove-Item\b[^\n]*-Recurse", text):
        return False
    targets = [m.group(1).strip() for m in _RM_TARGET.finditer(text)]
    if not targets:
        return False
    made = " ".join(m.group(1) for m in _MKDIR.finditer(text))
    return all(t and re.search(rf"(?<![\w.]){re.escape(t)}(?![\w])", made) for t in targets)


def _check_11_lite(code: CodeInput) -> CheckResult:
    srcs = _code_sources(code)
    bulk = [p for p, t in srcs if (_BULK_DELETE.search(t) or _LOOP_DELETE.search(t)) and not _only_regenerates(t)]
    if not bulk:
        from scanner.llm.snippets import locators
        if any(pat.search(t) for p, t in srcs for pat in locators(11, p)):
            return CheckResult(11, Status.NOT_CHECKED, ["삭제·덮어쓰기 코드가 있어 확인 절차는 정밀 점검에서 판정"])
        return CheckResult(11, Status.PASS, ["삭제·덮어쓰기 코드 없음"])  # 정밀 점검·정답과 같은 기준 (조각 없음 = 통과)
    unconfirmed = [p for p in bulk if not _CONFIRM_HINT.search(dict(srcs)[p])]
    if unconfirmed:
        return CheckResult(11, Status.FAIL, [f"폴더 통째·여러 파일을 확인 없이 지움: {', '.join(unconfirmed[:3])}"])
    return CheckResult(11, Status.NOT_CHECKED, ["한꺼번에 지우는 코드에 확인 단서가 있어 충분한지는 정밀 점검에서"])


_COMMENT_LINE = re.compile(r"^\s*(?:#|//|\*|/\*|<!--)")


def _check_09_lite(code: CodeInput) -> CheckResult:
    """9번 무료판 (2026-12-01): 실행 함수 인자에 값을 끼워 넣는 꼴이 **같은 줄에** 보이는 확실한 경우만 실패 (`snippets._RULE_FAIL_9`,
    정밀 채점이 LLM 없이도 실패로 보는 것과 같은 규칙). 주석 줄은 뺌. 조립을 다른 줄에서 하면 미점검(LLM 몫). 실행 코드가 없으면 통과."""
    from scanner.llm.snippets import _RULE_FAIL_9, locators

    srcs = _code_sources(code)
    hits = []
    for p, t in srcs:
        for line in t.splitlines():
            if _COMMENT_LINE.match(line):
                continue
            why = next((w for pat, w in _RULE_FAIL_9 if pat.search(line)), None)
            if why:
                hits.append(f"{p}: {why}")
                break
    if hits:
        return CheckResult(9, Status.FAIL, hits[:5])
    if any(pat.search(t) for p, t in srcs for pat in locators(9, p)):
        return CheckResult(9, Status.NOT_CHECKED, ["쿼리·명령 실행 코드가 있으나 값 조립이 같은 줄에 안 보임"])
    return CheckResult(9, Status.PASS, ["쿼리·명령 실행 코드 없음"])


def html_results(code: CodeInput) -> list[CheckResult]:
    """화면 HTML 파일이 있으면 23(viewport)·24(제목·미리보기)를 글자로. 없으면(스크립트 등) 결과 없음 — 해당 없음 감점을 주지 않는다.
    정밀 점검의 코드 입력도 같은 함수를 쓴다 (무료에서 찾은 문제는 유료에서도 찾음)."""
    entry = html_entry(code.sources())
    if entry is None:
        return []
    path, html = entry
    return [check_23_mobile.check_html(html, path), check_24_title_og.check_html(html, path)]


def code_results(code: CodeInput) -> list[CheckResult]:
    out = [m.scan_texts(code.sources()) for m in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys)]
    # 4번: zip·폴더에 .git이 있으면 옛 커밋까지 (2026-12-01 무료에 넣음, 브라우저판 lib/check/git.ts)
    out += [check_04_secret_files.check(code), _check_05_lite(code), check_08_excess_permissions.check(code), _check_09_lite(code), _check_11_lite(code),
            check_19_personal_info_in_code.check(code), check_21_portability.check(code), check_30_swallowed_errors.check(code),
            check_31_business_info.check_code(code), check_29_data_destinations.check(code)]
    if code.complete:  # zip = 프로젝트 전체일 때만 "lockfile·README 없음"을 단정할 수 있음
        out += [check_13_lockfile.check(code), check_20_readme.check(code)]
    return out + [r for r in html_results(code) if r.item_id != 23]  # 23 무료판 뺌 (2026-11-29)


def summarize(results: list[CheckResult], mode: str, seconds: Optional[float] = None,
              extra: Optional[list] = None, code: Optional[CodeInput] = None, url_sends: Optional[list] = None) -> dict:
    """결과 카드 (2026-11-29): 총점 없음. 경보 → 등급 묶음 → 그 밖 → 다듬기.
    **무엇이 문제인지만** (사용자 결정): 근거·위치는 키 노출(가린 값)도 내보내지 않음 → 세부·고치는 법은 유료. 키 노출은 경보 이름 + 재발급."""
    st = {r.item_id: r.status for r in results}
    fails = {r.item_id for r in results if r.status is Status.FAIL}
    alarms = [{"id": i, "title": ALARM_TITLES[i], "reissue": i in KEY_ITEMS} for i in ALARM_ITEMS if i in fails]
    groups: list = []
    if code is not None:
        ai = grades.ai_cost_group(st.get(5))
        groups += [g for g in (ai,) if g] + [grades.secrets_group(code, bool(fails & set(KEY_ITEMS))), grades.stability_group(st)]
        if st.get(31) not in (None, Status.NOT_APPLICABLE):
            groups.append(grades.business_group(st.get(31)))
    else:
        groups += list(extra or [])
        if st.get(31) is not Status.NOT_APPLICABLE:  # 결제가 없으면 묶음을 안 보임 (흐린 "정밀 채점에서"로 보이면 오해, 2026-11-30)
            groups.append(grades.business_group(st.get(31)))
    order = {"F": 0, "C": 1, "B": 2, "A": 3, "S": 4, None: 5}
    groups.sort(key=lambda g: order[g.grade])
    unknown_alarm = [i for i in ALARM_ITEMS if st.get(i) is Status.UNKNOWN]
    out = {
        "mode": mode,
        "seconds": seconds,
        "alarms": alarms,
        # 9번(인젝션)은 카드 뒷면에 (2026-12-01 사용자) → 앞면 "키·DB 노출 없음" 판단에서 뺌
        "clear": not [a for a in alarms if a["id"] not in BACK_ALARMS] and not [i for i in unknown_alarm if i not in BACK_ALARMS],
        "blocked": any("자동 요청을 막음" in e or "HTTP 403" in e for r in results if r.item_id in (1, 24) for e in r.evidence),   # "키·DB 노출 못 찾음" 표시 여부 (확인 못 한 경보 항목이 있으면 단정 안 함)
        # 등급 옆 이유 = 빠진 칸 이름만 (2026-11-30 사용자 결정, 11-29 "빠진 칸은 유료"를 바꿈). 근거·위치·고치는 법은 유료 그대로
        "grades": [{"key": g.key, "name": g.name, "grade": g.grade, "why": grades.why(g)} for g in groups],
        "others": [{"name": t, "ok": st[i] is Status.PASS} for i, t in OTHER_TITLES.items()
                   if st.get(i) in (Status.PASS, Status.FAIL)],
        # 주소 평가는 24·26번이 "배포 완성도" 묶음으로 들어가므로 다듬기 줄에서 뺌 (2026-11-30)
        "polish": [{"name": t, "ok": st[i] is Status.PASS} for i, t in POLISH_TITLES.items()
                   if st.get(i) in (Status.PASS, Status.FAIL) and not (code is None and i in (24, 26))],
    }
    if code is not None:
        # 데이터 보내는 곳 (29번, 판정 없음, 2026-12-01 무료에 넣음): 호스트·분류만, 주소 전체·파일 위치는 안 냄
        found = check_29_data_destinations.hosts_in_code([(p, t) for p, t in code.sources() if p.endswith(check_29_data_destinations.CODE_EXT)])
    elif url_sends is not None:  # 배포 주소 (2026-12-07 사용자: 주소 성적표에도 뒷면) — 첫 화면 HTML·JS에 적힌 곳만
        found = list(url_sends)
    if code is not None or url_sends is not None:
        hosts = sorted(found, key=lambda h: (check_29_data_destinations.category(h) == "기타", check_29_data_destinations.category(h), h))
        out["sends"] = [{"host": h, "kind": check_29_data_destinations.category(h)} for h in hosts[:SENDS_MAX]]
        out["sends_more"] = max(0, len(hosts) - SENDS_MAX)
    return out


def quick_url(url: str, deadline: float = URL_DEADLINE) -> dict:
    t = time.monotonic()
    sends: list = []
    res, extra = _url_all(url, deadline, sends=sends)
    return summarize(res, "quick_url", round(time.monotonic() - t, 1), extra=extra, url_sends=sends)


def quick_code(code: CodeInput) -> dict:
    t = time.monotonic()
    res = code_results(code)
    return summarize(res, "quick_code", round(time.monotonic() - t, 2), code=code)

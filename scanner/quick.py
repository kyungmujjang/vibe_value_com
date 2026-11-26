"""무료 빠른 점검 (2026-11-26 결정): 몇 초 안에, LLM 토큰 0, 같은 입력이면 같은 점수.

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
    check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys, check_04_secret_files, check_08_excess_permissions,
    check_13_lockfile, check_14_https, check_15_security_headers, check_17_error_leak, check_19_personal_info_in_code,
    check_21_portability, check_24_title_og, check_25_unfinished, check_26_dev_settings,
)
from scanner.checks._secrets import run_on_url
from scanner.code_input import CodeInput
from scanner.collect import PageSources, collect_static, default_fetch
from scanner.http import default_request
from scanner.result import CheckResult, Status
from scanner.scoring import SEVERITY

URL_DEADLINE = 9.0   # 초. "10초 안" 목표에서 응답 만들 여유를 남김
REQUEST_TIMEOUT = 4.0
QUICK_URL_ITEMS = (1, 2, 3, 14, 15, 17, 23, 24, 25, 26)   # 23·25는 빠른 점검용 가벼운 기준 (아래)
QUICK_CODE_ITEMS = (1, 2, 3, 4, 5, 8, 11, 13, 19, 21)  # 4 = 값이 채워진 .env 파일 (2026-11-26)  # 13은 zip(프로젝트 전체)일 때만, 5·11은 규칙으로 확실한 실패만
# 20(README)·22(LICENSE)는 무료에서 뺌 (2026-11-26 사용자 결정): 거의 모든 zip에서 깎여 혼자 작업용 점수를 좌우했음. 정밀 점검에는 남음.
FREE_WEIGHT = {"치명": 4, "높음": 3, "중간": 2, "낮음": 1}  # 무료 점수 가중치 (정밀 점수의 25·5·3·2보다 완만)
CRITICAL_FACTOR = 0.6  # 치명 실패 1개마다 곱함
KEY_ITEMS = (1, 2, 3, 4)  # 키 노출·.env 파일은 무료에서도 위치와 재발급 안내까지 (안전 예외)
MIN_CHECKED = 3  # 이보다 적게 판정하면 점수를 내지 않는다 (항목 하나로 낸 점수는 오해만 줌)
REISSUE = "노출된 키는 이미 남이 봤을 수 있습니다. 지금 바로 재발급(폐기 후 새로 발급)하세요."
UPSELL = "정밀 점검은 28개 항목을 보고, 문제마다 근거·설명·AI 코딩 도구에 붙여 넣을 수정 문장을 드립니다."

# CLAUDE.md 점검 항목 표의 "묶음"
GROUP = {**{i: "비밀값·비용" for i in (1, 2, 3, 4, 5)}, **{i: "데이터·권한" for i in (6, 7, 8, 9, 10)},
         **{i: "안전한 실행" for i in (11, 12, 13)}, **{i: "웹 배포" for i in (14, 15, 16, 17)},
         **{i: "개인정보·법" for i in (18, 19)}, **{i: "공유 준비" for i in (20, 21, 22, 23, 24)},
         25: "완성도", 26: "배포·운영", 27: "성능·비용", 28: "사용성"}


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
    return CheckResult(26, Status.PASS, ["결제 테스트 키·개발용 빌드 글자 없음 (화면 디버그 표시는 정밀 점검에서)"])


_TAG = re.compile(r"<(script|style)\b[^>]*>.*?</\1>|<[^>]+>", re.S | re.I)
_VIEWPORT = re.compile(r"<meta[^>]+name\s*=\s*[\"']?viewport", re.I)


def _check_23_lite(page: PageSources) -> CheckResult:
    html = dict(page.sources).get(page.url)
    if html is None:
        return CheckResult(23, Status.UNKNOWN, ["첫 화면을 받지 못함"])
    if _VIEWPORT.search(html):
        return CheckResult(23, Status.PASS, ["viewport 태그 있음 (휴대폰 폭 넘침은 정밀 점검에서)"])
    return CheckResult(23, Status.FAIL, ["viewport 태그 없음 — 휴대폰에서 화면이 작게 보임"])


def _check_25_lite(page: PageSources) -> CheckResult:
    html = dict(page.sources).get(page.url)
    if html is None:
        return CheckResult(25, Status.UNKNOWN, ["첫 화면을 받지 못함"])
    text = " ".join(_TAG.sub(" ", html).split())
    marks = check_25_unfinished.find_text_marks(text)
    if marks:
        return CheckResult(25, Status.FAIL, marks)
    if len(text) < 40:  # 화면 글자를 JS가 그림 → 원문으로는 판단 못 함
        return CheckResult(25, Status.NOT_CHECKED, ["화면 글자가 JS로 그려져 빠른 점검으로는 못 봄 (정밀 점검에서)"])
    return CheckResult(25, Status.PASS, ["첫 화면 글자에 미완성 표시 없음"])


def url_results(url: str, deadline: float = URL_DEADLINE, fetch=None, request=None) -> list[CheckResult]:
    dl = _Deadline(deadline)
    given_fetch, given_request = fetch, request  # 테스트용 가짜 함수 (없으면 실제 요청)

    def fetch(u):  # noqa: F811  마감이 지났으면 요청 전에 TimeoutError
        t = dl.timeout()
        return given_fetch(u) if given_fetch else default_fetch(u, timeout=t)

    def request(u):  # noqa: F811
        t = dl.timeout()
        return given_request(u) if given_request else default_request(u, timeout=t)

    with ThreadPoolExecutor(max_workers=5) as ex:
        f_page = ex.submit(collect_static, url, fetch)
        f14 = ex.submit(_safe, 14, lambda: check_14_https.check(url, request=request))
        f15 = ex.submit(_safe, 15, lambda: check_15_security_headers.check(url, request=request))
        f17 = ex.submit(_safe, 17, lambda: check_17_error_leak.check(url, request=request))  # 증표 없음 → 탐색 입력 없음
        try:
            page = f_page.result()
        except Exception as e:
            page = PageSources(url)
            page.problems.append(f"첫 화면을 받지 못함 ({type(e).__name__})")
        f24 = ex.submit(_safe, 24, lambda: check_24_title_og.check(url, request=request, page=page))
        out = [_safe(m.ITEM_ID, lambda m=m: run_on_url(m.ITEM_ID, m.scan_texts, url, page=page))
               for m in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys)]
        out += [f14.result(), f15.result(), f17.result(), _check_23_lite(page), f24.result(), _check_25_lite(page),
                _check_26(page)]
    return out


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
    if not code.complete:  # 붙여 넣은 일부에 없다고 다른 파일에도 없다고 단정하지 않는다
        return CheckResult(5, Status.NOT_CHECKED, ["붙여 넣은 파일에 비용 제한이 없음 — 다른 파일까지는 정밀 점검에서"])
    return CheckResult(5, Status.FAIL, [f"AI를 부르는데({', '.join(calls[:3])}) 응답 길이·입력 길이·호출 횟수 제한이 코드 어디에도 없음"])


def _check_11_lite(code: CodeInput) -> CheckResult:
    srcs = _code_sources(code)
    bulk = [p for p, t in srcs if _BULK_DELETE.search(t) or _LOOP_DELETE.search(t)]
    if not bulk:
        from scanner.llm.snippets import locators
        if any(pat.search(t) for p, t in srcs for pat in locators(11, p)):
            return CheckResult(11, Status.NOT_CHECKED, ["삭제·덮어쓰기 코드가 있어 확인 절차는 정밀 점검에서 판정"])
        return CheckResult(11, Status.PASS, ["삭제·덮어쓰기 코드 없음"])  # 정밀 점검·정답과 같은 기준 (조각 없음 = 통과)
    unconfirmed = [p for p in bulk if not _CONFIRM_HINT.search(dict(srcs)[p])]
    if unconfirmed:
        return CheckResult(11, Status.FAIL, [f"폴더 통째·여러 파일을 확인 없이 지움: {', '.join(unconfirmed[:3])}"])
    return CheckResult(11, Status.NOT_CHECKED, ["한꺼번에 지우는 코드에 확인 단서가 있어 충분한지는 정밀 점검에서"])


def code_results(code: CodeInput) -> list[CheckResult]:
    out = [m.scan_texts(code.sources()) for m in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys)]
    out += [_check_05_lite(code), _check_11_lite(code)]
    mods = [check_04_secret_files, check_08_excess_permissions, check_19_personal_info_in_code, check_21_portability]
    if code.complete:  # zip = 프로젝트 전체일 때만 "없음"을 판단할 수 있는 항목
        mods += [check_13_lockfile]
    out += [m.check(code) for m in mods]
    return out


def free_score(results: list[CheckResult]) -> dict:
    """무료 점수 0~100. 랜덤 없음 (2026-11-26).
    - 판정 항목(통과·실패·확인 불가)의 심각도 가중치 합 중 통과한 가중치 비율 × 100.
      처음엔 "통과 개수 구간 + 구간 안 위치는 심각도"였는데, 키 노출(치명) 하나가 공유 미리보기(낮음) 하나와 같은 한 칸이라
      키가 노출된 앱이 66~88점이 나왔음 → 가중치로 바꿈.
    - 치명 실패 1개마다 ×0.6: 위를 자르는 상한이 아니라 곱셈이라 다른 문제를 고쳐도 점수가 계속 오른다.
    - 해당 없음 1개마다 −1 (최대 5): 기능이 적은 프로그램이 쉽게 100을 받지 않게.
    - 판정 항목이 MIN_CHECKED개 미만이면 점수를 내지 않는다.
    """
    judged = [r for r in results if r.status in (Status.PASS, Status.FAIL, Status.UNKNOWN)]
    na = sum(r.status is Status.NOT_APPLICABLE for r in results)
    crit = sum(r.status is Status.FAIL and SEVERITY[r.item_id] == "치명" for r in results)
    out = {"passed": sum(r.status is Status.PASS for r in judged), "judged": len(judged), "not_applicable": na,
           "critical_failures": crit, "value": None}
    if len(judged) < MIN_CHECKED:
        out["note"] = f"판정한 항목이 {len(judged)}개뿐이라 점수 없음 — 정밀 점검에서 확인"
        return out
    w = lambda r: FREE_WEIGHT[SEVERITY[r.item_id]]  # noqa: E731
    ratio = sum(w(r) for r in judged if r.status is Status.PASS) / sum(w(r) for r in judged)
    out["value"] = max(0, round(100 * ratio * CRITICAL_FACTOR ** crit) - min(5, na))
    return out


def summarize(results: list[CheckResult], mode: str, seconds: Optional[float] = None) -> dict:
    """빠른 점검 결과 카드: 점수 1개 + 통과 개수 + 문제 분야·개수. 키 노출 말고는 근거를 내보내지 않는다."""
    fails = [r for r in results if r.status is Status.FAIL]
    groups: dict[str, int] = {}
    for r in fails:
        groups[GROUP[r.item_id]] = groups.get(GROUP[r.item_id], 0) + 1
    keys = [e for r in fails if r.item_id in KEY_ITEMS for e in r.evidence]
    return {
        "mode": mode,
        "seconds": seconds,
        "score": free_score(results),
        "scope": f"빠른 점검 {len(results)}개 항목 / 정밀 점검 28개",
        "problems": {"count": len(fails), "by_group": groups},
        "critical_problem": any(SEVERITY[r.item_id] == "치명" for r in fails),
        "keys": keys,
        "notices": ([REISSUE] if keys else []) + [UPSELL],
    }


def quick_url(url: str, deadline: float = URL_DEADLINE) -> dict:
    t = time.monotonic()
    res = url_results(url, deadline)
    return summarize(res, "quick_url", round(time.monotonic() - t, 1))


def quick_code(code: CodeInput) -> dict:
    t = time.monotonic()
    res = code_results(code)
    return summarize(res, "quick_code", round(time.monotonic() - t, 2))

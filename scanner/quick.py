"""무료 빠른 점검 (2026-11-26 결정): 몇 초 안에, LLM 토큰 0, 같은 입력이면 같은 점수.

- 유료 정밀 점검(`scanner.url_scan`·`scanner.code_checks` + LLM)과 **같은 규칙의 일부만** 쓴다 → 빠른 점검에서 찾은 문제는 정밀 점검에서도 찾는다.
- 배포 주소(웹앱): 브라우저 없이 HTML·JS·응답 헤더만. 1·2·3(키), 14(HTTPS), 15(헤더), 17(없는 경로 오류 노출, 탐색 입력 없음),
  24(제목·미리보기), 26(결제 테스트 키·개발 빌드 글자). 요청은 병렬, 전체 `URL_DEADLINE`초 마감.
  마감까지 못 받은 것은 그 항목만 확인 불가. 화면이 실행 중에 불러오는 JS는 못 본다(정밀 점검은 브라우저로 봄).
- 코드: 글자 규칙만 — 1·2·3·8·13·19·21. 12번(패키지 저장소 조회)은 외부 요청이라 뺀다.
- 결과는 자세하지 않게: 점수 3개(빠른 점검 범위 안) + 점검 범위 + 문제 분야·개수. **키 노출(1~3번)만 위치(가린 값)와 재발급 안내까지** (안전 예외).
"""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

from scanner.checks import (
    check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys, check_08_excess_permissions,
    check_13_lockfile, check_14_https, check_15_security_headers, check_17_error_leak, check_19_personal_info_in_code,
    check_21_portability, check_24_title_og, check_26_dev_settings,
)
from scanner.checks._secrets import run_on_url
from scanner.code_input import CodeInput
from scanner.collect import PageSources, collect_static, default_fetch
from scanner.http import default_request
from scanner.result import CheckResult, Status
from scanner.scoring import ALL_ITEMS, quality_score, share_security_score, solo_score

URL_DEADLINE = 9.0   # 초. "10초 안" 목표에서 응답 만들 여유를 남김
REQUEST_TIMEOUT = 4.0
QUICK_URL_ITEMS = (1, 2, 3, 14, 15, 17, 24, 26)
QUICK_CODE_ITEMS = (1, 2, 3, 8, 13, 19, 21)
KEY_ITEMS = (1, 2, 3)
MIN_CHECKED = 3  # 이보다 적게 판정한 점수는 숫자로 보여 주지 않는다 (예: 완성도 7개 중 1개만 보고 -100은 오해만 줌)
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
        out += [f14.result(), f15.result(), f17.result(), f24.result(), _check_26(page)]
    return out


def code_results(code: CodeInput) -> list[CheckResult]:
    out = [m.scan_texts(code.sources()) for m in (check_01_api_keys, check_02_payment_social_keys, check_03_db_admin_keys)]
    out += [m.check(code) for m in (check_08_excess_permissions, check_13_lockfile, check_19_personal_info_in_code,
                                    check_21_portability)]
    return out


def _score(s) -> dict:
    shown = s.value is not None and s.checked >= MIN_CHECKED
    return {"value": round(s.value) if shown else None, "checked": s.checked, "total": s.total,
            "note": None if shown else f"점검 항목이 적어 점수 없음 ({s.total}개 중 {s.checked}개) — 정밀 점검에서 확인"}


def summarize(results: list[CheckResult], mode: str, seconds: Optional[float] = None) -> dict:
    """빠른 점검 결과 카드. 키 노출 말고는 근거를 내보내지 않는다."""
    by_id = {r.item_id: r for r in results}
    full = [by_id.get(i) or CheckResult(i, Status.NOT_CHECKED, []) for i in ALL_ITEMS]
    fails = [r for r in full if r.status is Status.FAIL]
    groups: dict[str, int] = {}
    for r in fails:
        groups[GROUP[r.item_id]] = groups.get(GROUP[r.item_id], 0) + 1
    keys = [e for r in fails if r.item_id in KEY_ITEMS for e in r.evidence]
    solo, share, quality = solo_score(full), share_security_score(full), quality_score(full)
    return {
        "mode": mode,
        "seconds": seconds,
        "scores": {"solo": _score(solo), "share_security": _score(share), "quality": _score(quality)},
        "scope": f"빠른 점검 {len(results)}개 항목 / 정밀 점검 28개",
        "problems": {"count": len(fails), "by_group": groups},
        "unknown": sum(r.status is Status.UNKNOWN for r in full),
        "critical_problem": bool(solo.critical_failures or share.critical_failures),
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

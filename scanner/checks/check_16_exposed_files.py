"""점검 항목 16: 소스맵·민감 파일 공개. **능동 점검 — 소유 인증 증표가 없으면 요청을 하나도 보내지 않는다.**

실패 조건 (CLAUDE.md): 아래가 실제로 200 + 해당 내용으로 열림.
- JS 파일의 소스맵(`.js.map`, `sourceMappingURL`이 가리키는 파일): JSON이고 `mappings`가 있음.
  `sourceMappingURL` 주석만으로는 판정하지 않는다 (3호: 주석은 있지만 Vercel이 403).
- `/.env`: HTML이 아니고 `이름=값` 줄이 있음. 근거에는 변수 이름만 쓰고 값은 쓰지 않는다.
- `/.git/config`(`[core]`), `/.git/HEAD`(`ref: refs/`).
- 단일 페이지 앱은 없는 주소에도 200 + 첫 화면을 돌려주므로 상태 코드만으로 판정하지 않는다.

상태: 하나라도 열림 → 실패 / 모두 403·404 등으로 막힘 → 통과 /
하나라도 응답을 못 받음(연결 실패·5xx·429) 또는 JS 수집 문제 → 확인 불가 / 소유 인증 없음 → 미점검.
이동(3xx)은 따라가지 않는다 (다른 곳으로 보내면 열리지 않은 것으로 본다).
"""
from __future__ import annotations

import json
import re
from typing import Callable, Optional
from urllib.parse import urljoin, urlsplit

from scanner.collect import PageSources, collect, same_site
from scanner.http import Request, Response, default_request
from scanner.ownership import OwnershipProof, is_verified
from scanner.result import CheckResult, Status

ITEM_ID = 16
MAX_MAPS = 50
NOT_VERIFIED = "소유 인증 전에는 민감 경로에 요청하지 않음 (능동 점검)"
SENSITIVE_PATHS = ("/.env", "/.git/config", "/.git/HEAD")

_SOURCE_MAP_URL = re.compile(r"[#@]\s*sourceMappingURL\s*=\s*([^\s'\"*]+)")
_ENV_LINE = re.compile(r"(?m)^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=")


def map_urls(page: PageSources) -> list[str]:
    urls: list[str] = []
    for src, text in page.sources:
        if not urlsplit(src).path.endswith(".js"):
            continue
        cands = [src + ".map"]
        for m in _SOURCE_MAP_URL.finditer(text[-2000:]):  # 주석은 파일 끝에 붙는다
            ref = m.group(1)
            if not ref.startswith("data:"):
                cands.append(urljoin(src, ref))
        for u in cands:
            if same_site(u, page.url) and u not in urls:
                urls.append(u)
    return urls[:MAX_MAPS]


def is_source_map(text: str) -> bool:
    try:
        data = json.loads(text)
    except ValueError:
        return False
    return isinstance(data, dict) and "mappings" in data


def env_names(text: str) -> list[str]:
    if text.lstrip()[:1] == "<":
        return []
    return _ENV_LINE.findall(text)


def judge_response(kind: str, resp: Response) -> tuple[Optional[str], Optional[str]]:
    """(문제 근거, 확인 불가 사유) 반환."""
    if resp.status == 429 or resp.status >= 500:
        return None, f"{resp.url} 응답 HTTP {resp.status}"
    if resp.status != 200:
        return None, None
    path = urlsplit(resp.url).path
    if kind == "map" and is_source_map(resp.text):
        return f"소스맵 공개: {path} (원본 코드를 그대로 볼 수 있음)", None
    if path == "/.env":
        names = env_names(resp.text)
        if names:
            shown = ", ".join(names[:5]) + (" 등" if len(names) > 5 else "")
            return f"/.env 공개: 변수 {len(names)}개 ({shown}) — 값은 기록하지 않음. 모든 키를 지금 바로 재발급하세요", None
    if path == "/.git/config" and "[core]" in resp.text:
        return "/.git/config 공개 (저장소 전체를 내려받을 수 있음)", None
    if path == "/.git/HEAD" and resp.text.lstrip().startswith("ref: refs/"):
        return "/.git/HEAD 공개 (저장소 전체를 내려받을 수 있음)", None
    return None, None


def check(
    url: str,
    proof: Optional[OwnershipProof] = None,
    request: Optional[Request] = None,
    page: Optional[PageSources] = None,
    collector: Optional[Callable[[str], PageSources]] = None,
    **_: object,
) -> CheckResult:
    if not is_verified(proof, url):  # 요청을 보내기 전에 막는다
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_VERIFIED])
    request = request or default_request
    if page is None:
        page = (collector or collect)(url)

    problems, unknown = [], list(page.problems)
    if not page.sources:
        unknown.append("첫 화면을 받지 못해 JS 목록을 모르므로 소스맵을 확인하지 못함")
    base = f"{urlsplit(url).scheme}://{urlsplit(url).netloc}"
    targets = [("map", u) for u in map_urls(page)] + [("file", base + p) for p in SENSITIVE_PATHS]
    for kind, target in targets:
        try:
            resp = request(target)
        except Exception as e:
            unknown.append(f"{target} 요청 실패 ({type(e).__name__})")
            continue
        found, why = judge_response(kind, resp)
        if found:
            problems.append(found)
        if why:
            unknown.append(why)
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems + unknown)
    if unknown:
        return CheckResult(ITEM_ID, Status.UNKNOWN, unknown)
    return CheckResult(ITEM_ID, Status.PASS, [f"소스맵 {len(targets) - len(SENSITIVE_PATHS)}개·민감 경로 {len(SENSITIVE_PATHS)}개 모두 열리지 않음"])

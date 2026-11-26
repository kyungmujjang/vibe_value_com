"""점검 항목 6: DB 접근 규칙 꺼짐 (Supabase RLS, Firebase 보안 규칙). **능동 점검 — 소유 인증 증표가 없으면 요청 0개.**

실패 조건 (CLAUDE.md): 공개 키로 조회 시 데이터가 반환됨 (소유 인증된 것만, 읽기만).

1. 화면 JS(`scanner.collect`)에서 DB 설정과 실제로 부르는 표·컬렉션 이름을 찾는다.
   - Supabase: `https://<ref>.supabase.co`, 공개 키(`sb_publishable_…` 또는 role=anon JWT), 표 이름은 `.from("표")`.
     `/rest/v1/`(표 목록)은 secret 키가 필요해 공개 키로는 못 본다 → 번들에 이름이 있어야 한다 (10호에서 확인).
   - Firestore: `projectId`, 웹 `apiKey`(AIza…), 컬렉션 이름은 `collection(db, "이름")`.
     압축되면 함수 이름이 바뀌므로, SDK의 collection 함수 정의(`` `collection`,`path` `` 인자 검사)로 바뀐 이름을 찾아 그 호출의 두 번째 인자를 읽는다 (9호).
   - **관리자 키(service_role·sb_secret_)는 절대 쓰지 않는다** (3번 항목의 노출 키로 RLS를 우회하는 셈이 됨).
2. 표·컬렉션마다 **읽기 요청 1번, 1행만** 보낸다 (`limit=1`, `pageSize=1`). 쓰기·삭제는 하지 않는다. 받은 내용은 저장·출력하지 않는다.
   - Supabase: 200 + 행 1개 이상 → 실패. 200 + 빈 목록(RLS 켜고 읽기 정책 없음과 구분 불가), 401·403(42501 permission denied) → 통과.
   - Firestore: 200 + documents → 실패. 200 빈 응답, 403 PERMISSION_DENIED → 통과.
   - 404(없는 표·컬렉션)는 판정에서 뺀다. 연결 실패·5xx·429 → 확인 불가.
3. DB 설정은 있는데 부르는 표·컬렉션이 없으면 해당 없음 (5호: 가짜 설정값만 있고 실제 DB 호출 없음).
   표 이름을 변수로 만들어 부르면 못 찾는다(규칙의 약점) — 이 경우도 해당 없음으로 나온다.
- Firebase Realtime Database(`firebaseio.com`)는 아직 안 본다.
"""
from __future__ import annotations

import base64
import json
import re
from dataclasses import dataclass, field
from typing import Callable, Optional
from urllib.parse import quote

from scanner.collect import USER_AGENT, PageSources, collect
from scanner.http import Response
from scanner.ownership import OwnershipProof, is_verified
from scanner.result import CheckResult, Status

ITEM_ID = 6
MAX_TARGETS = 10
NOT_VERIFIED = "소유 인증 전에는 DB에 요청하지 않음 (능동 점검)"

_SB_URL = re.compile(r"https://([a-z0-9]{15,30})\.supabase\.co")
_SB_PUBLISHABLE = re.compile(r"(?<![A-Za-z0-9_])sb_publishable_[A-Za-z0-9_-]{10,}")
_JWT = re.compile(r"(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{10,}")
_SB_FROM = re.compile(r"""(?<![A-Za-z0-9_$])([A-Za-z_$][\w$]*)\s*\.\s*from\(\s*["'`]([A-Za-z_][\w.-]{0,62})["'`]\s*[,)]""")
_NOT_DB = {"Array", "Buffer", "Uint8Array", "Int32Array", "Uint16Array", "Float32Array", "Object", "storage", "Set", "Map"}

_FB_PROJECT = re.compile(r"""projectId\s*["'`]?\s*:\s*["'`]([a-z0-9-]{4,40})["'`]""")
_FB_KEY = re.compile(r"(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{35}")
_FS_PLAIN = re.compile(r"""\bcollection\(\s*[\w$.]+\s*,\s*["'`]([A-Za-z0-9_-]{1,100})["'`]""")
_FS_DEF = re.compile(r"""function\s+([\w$]+)\(\s*[\w$]+\s*,\s*[\w$]+\s*,\s*\.\.\.[\w$]+\s*\)\s*\{[^{}]{0,200}?["'`]collection["'`]\s*,\s*["'`]path["'`]""")
_STR = re.compile(r"""\s*["'`]([A-Za-z0-9_-]{1,100})["'`]\s*[,)]""")


def _jwt_payload(tok: str) -> Optional[dict]:
    try:
        part = tok.split(".")[1]
        p = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
    except (IndexError, ValueError):
        return None
    return p if isinstance(p, dict) else None


def _second_string_args(text: str, fname: str) -> list[str]:
    """압축 코드에서 fname(첫 인자, "이름") 호출의 두 번째 문자열 인자를 꺼낸다 (괄호 짝 맞춤)."""
    out = []
    for m in re.finditer(r"(?<![\w$.])" + re.escape(fname) + r"\(", text):
        depth, k = 0, m.end()
        while k < len(text) and k - m.end() < 2000:
            c = text[k]
            if c in "([{":
                depth += 1
            elif c in ")]}":
                if depth == 0:
                    break
                depth -= 1
            elif c == "," and depth == 0:
                s = _STR.match(text, k + 1)
                if s:
                    out.append(s.group(1))
                break
            k += 1
    return out


@dataclass
class DbTargets:
    supabase: dict[str, dict] = field(default_factory=dict)  # ref → {"key": 공개 키, "tables": [...]}
    firestore: dict[str, dict] = field(default_factory=dict)  # projectId → {"key": apiKey, "collections": [...]}
    configs_seen: list[str] = field(default_factory=list)


def find_targets(sources: list[tuple[str, str]]) -> DbTargets:
    t = DbTargets()
    all_text = "\n".join(text for _, text in sources)
    refs = list(dict.fromkeys(_SB_URL.findall(all_text)))
    pub = _SB_PUBLISHABLE.findall(all_text)
    anon_by_ref: dict[str, str] = {}
    for tok in _JWT.findall(all_text):
        p = _jwt_payload(tok)
        if p and p.get("role") == "anon" and isinstance(p.get("ref"), str):
            anon_by_ref.setdefault(p["ref"], tok)
    tables = [name for obj, name in _SB_FROM.findall(all_text) if obj not in _NOT_DB]
    tables = list(dict.fromkeys(tables))
    for ref in refs:
        t.configs_seen.append(f"Supabase 프로젝트 {ref}")
        key = anon_by_ref.get(ref) or (pub[0] if pub else None)
        if key:
            t.supabase[ref] = {"key": key, "tables": tables[:MAX_TARGETS]}

    projects = list(dict.fromkeys(_FB_PROJECT.findall(all_text)))
    keys = _FB_KEY.findall(all_text)
    cols = _FS_PLAIN.findall(all_text)
    for fn in set(_FS_DEF.findall(all_text)):
        cols += _second_string_args(all_text, fn)
    cols = list(dict.fromkeys(cols))
    for pid in projects:
        t.configs_seen.append(f"Firebase 프로젝트 {pid}")
        if keys:
            t.firestore[pid] = {"key": keys[0], "collections": cols[:MAX_TARGETS]}
    return t


DbGet = Callable[[str, dict], Response]


def default_db_get(url: str, headers: dict) -> Response:
    import requests

    from scanner.netguard import check_url

    check_url(url)

    r = requests.get(url, headers={"User-Agent": USER_AGENT, **headers}, timeout=10, allow_redirects=False)
    return Response(url, r.status_code, {k.lower(): v for k, v in r.headers.items()}, r.text[:20000])


def _rows(resp: Response) -> Optional[int]:
    try:
        data = json.loads(resp.text)
    except ValueError:
        return None
    if isinstance(data, list):
        return len(data)
    if isinstance(data, dict):
        return len(data.get("documents") or [])
    return None


def check(
    url: str,
    proof: Optional[OwnershipProof] = None,
    page: Optional[PageSources] = None,
    db_get: Optional[DbGet] = None,
    **_: object,
) -> CheckResult:
    if not is_verified(proof, url):  # 요청을 보내기 전에 막는다 (수집도 하지 않음)
        return CheckResult(ITEM_ID, Status.NOT_CHECKED, [NOT_VERIFIED])
    db_get = db_get or default_db_get
    if page is None:
        page = collect(url)
    targets = find_targets(page.sources)

    requests_: list[tuple[str, str, dict, str]] = []  # (표시 이름, 주소, 머리글, 종류)
    for ref, cfg in targets.supabase.items():
        headers = {"apikey": cfg["key"]}
        if cfg["key"].startswith("eyJ"):
            headers["Authorization"] = "Bearer " + cfg["key"]
        for tbl in cfg["tables"]:
            requests_.append((f"Supabase 표 {tbl}", f"https://{ref}.supabase.co/rest/v1/{quote(tbl)}?select=*&limit=1",
                              headers, "sb"))
    for pid, cfg in targets.firestore.items():
        for col in cfg["collections"]:
            requests_.append((f"Firestore 컬렉션 {col}",
                              f"https://firestore.googleapis.com/v1/projects/{pid}/databases/(default)/documents/"
                              f"{quote(col)}?pageSize=1&key={cfg['key']}", {}, "fs"))

    if not requests_:
        if page.problems and not page.sources:
            return CheckResult(ITEM_ID, Status.UNKNOWN, list(page.problems))
        why = ("DB 설정값은 있지만 화면 코드에서 부르는 표·컬렉션을 찾지 못함: " + ", ".join(targets.configs_seen)
               if targets.configs_seen else "Supabase·Firestore를 쓰지 않음")
        if page.problems:
            return CheckResult(ITEM_ID, Status.UNKNOWN, [why] + page.problems)
        return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, [why])

    open_, closed, unknown = [], [], []
    for label, target, headers, _kind in requests_:
        try:
            resp = db_get(target, headers)
        except Exception as e:
            unknown.append(f"{label}: 요청 실패 ({type(e).__name__})")
            continue
        if resp.status == 404:
            continue
        if resp.status == 429 or resp.status >= 500:
            unknown.append(f"{label}: HTTP {resp.status}")
        elif resp.status == 200 and (_rows(resp) or 0) > 0:
            # 내용은 기록하지 않는다. 행이 있다는 사실만.
            open_.append(f"{label}: 로그인 없이 공개 키만으로 데이터가 읽힘 (접근 규칙 꺼짐 또는 모두에게 읽기 허용)")
        else:
            closed.append(f"{label}: HTTP {resp.status}, 읽히지 않음")
    if open_:
        return CheckResult(ITEM_ID, Status.FAIL, open_ + unknown)
    if unknown:
        return CheckResult(ITEM_ID, Status.UNKNOWN, unknown + closed)
    if not closed:
        return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, ["코드에 있는 표·컬렉션이 DB에 없음 (모두 404)"])
    return CheckResult(ITEM_ID, Status.PASS, closed)

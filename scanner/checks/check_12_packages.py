"""점검 항목 12: 취약하거나 존재하지 않는 패키지.

실패 조건 (CLAUDE.md): 취약점 DB에 걸리거나 패키지 저장소에 없는 이름.
- 대상은 **직접 의존성**만: package.json의 dependencies·devDependencies, requirements.txt의 줄.
  lockfile 속 간접 의존성은 보지 않는다 (예: firebase SDK가 끌고 오는 서버용 @grpc/grpc-js — 브라우저 앱엔 실제 위험이 낮음, 9호).
- 없는 이름: npm 저장소(`registry.npmjs.org/<이름>`)·PyPI(`pypi.org/pypi/<이름>/json`)가 404 → 실패.
  AI가 지어낸 패키지 이름을 누군가 먼저 등록해 악성 코드를 심는 공격(슬롭스쿼팅)의 입구라서 본다.
- 취약점: **정확한 버전을 알 때만** 본다 (lockfile의 설치 버전, 또는 `1.2.3`·`==1.2.3`처럼 고정된 값).
  npm은 `npm audit`이 쓰는 일괄 조회(`/-/npm/v1/security/advisories/bulk`), Python은 PyPI 응답의 `vulnerabilities`.
  버전 범위(`^1.2.0`)만 있으면 실제 설치 버전을 몰라 그 패키지의 취약점은 미점검으로 근거에 적는다 (13번이 따로 감점).
- 요청은 패키지 저장소(우리 쪽 조회)에만 보낸다. 사용자 서버에는 보내지 않는다.
- 저장소 조회가 하나라도 실패하고 문제를 못 찾았으면 확인 불가.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import PurePosixPath
from typing import Callable, Optional
from urllib.parse import quote

from scanner.checks.check_13_lockfile import requirements_lines
from scanner.code_input import CodeInput
from scanner.collect import USER_AGENT
from scanner.result import CheckResult, Status

ITEM_ID = 12
MAX_PACKAGES = 100
NPM = "https://registry.npmjs.org"
PYPI = "https://pypi.org/pypi"
_EXACT = re.compile(r"^v?\d+\.\d+\.\d+(?:[-+][\w.-]+)?$")
_NON_REGISTRY = ("file:", "link:", "workspace:", "git", "http:", "https:", "github:", "portal:", "patch:")
_REQ = re.compile(r"^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?\s*(?:==\s*([\w.+!-]+))?")


@dataclass(frozen=True)
class Package:
    ecosystem: str  # "npm" | "PyPI"
    name: str
    version: Optional[str]  # 정확한 버전, 모르면 None
    source: str


# (method, url, json body) → (상태 코드, JSON 또는 None)
HttpJson = Callable[[str, str, Optional[dict]], tuple[int, Optional[object]]]


def default_http_json(method: str, url: str, body: Optional[dict] = None) -> tuple[int, Optional[object]]:
    import requests

    headers = {"User-Agent": USER_AGENT, "Accept": "application/vnd.npm.install-v1+json, application/json"}
    r = requests.request(method, url, json=body, headers=headers, timeout=15)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, None


def _lock_versions(ci: CodeInput, manifest_path: str) -> dict[str, str]:
    lock_path = str(PurePosixPath(manifest_path).with_name("package-lock.json"))
    for f in ci.files:
        if f.path == lock_path or (f.name == "package-lock.json" and len(ci.find("package.json")) == 1):
            try:
                data = json.loads(f.text)
            except ValueError:
                return {}
            out = {}
            for key, info in (data.get("packages") or {}).items():
                if key.startswith("node_modules/") and key.count("node_modules/") == 1 and isinstance(info, dict):
                    out[key[len("node_modules/"):]] = info.get("version")
            for name, info in (data.get("dependencies") or {}).items():  # lockfileVersion 1
                if isinstance(info, dict):
                    out.setdefault(name, info.get("version"))
            return {k: v for k, v in out.items() if v}
    return {}


def find_packages(ci: CodeInput) -> list[Package]:
    pkgs: list[Package] = []
    for f in ci.find("package.json"):
        try:
            data = json.loads(f.text)
        except ValueError:
            continue
        if not isinstance(data, dict):
            continue
        locked = _lock_versions(ci, f.path)
        for section in ("dependencies", "devDependencies"):
            for name, spec in (data.get(section) or {}).items():
                spec = str(spec).strip()
                if spec.startswith("npm:"):  # 별칭: "npm:진짜이름@버전"
                    real = spec[4:]
                    at = real.rfind("@")
                    name, spec = (real[:at], real[at + 1:]) if at > 0 else (real, "")
                elif spec.startswith(_NON_REGISTRY) or "/" in spec and not spec.startswith("@"):
                    continue
                version = locked.get(name) or (spec.lstrip("v=") if _EXACT.match(spec.lstrip("=")) else None)
                pkgs.append(Package("npm", name, version, f.path))
    for line in requirements_lines(ci):
        m = _REQ.match(line)
        if m:
            pkgs.append(Package("PyPI", m.group(1), m.group(2), "requirements.txt"))
    seen, out = set(), []
    for p in pkgs:
        if (p.ecosystem, p.name, p.version) not in seen:
            seen.add((p.ecosystem, p.name, p.version))
            out.append(p)
    return out[:MAX_PACKAGES]


def check(code: CodeInput, http_json: Optional[HttpJson] = None) -> CheckResult:
    http_json = http_json or default_http_json
    pkgs = find_packages(code)
    if not pkgs:
        return CheckResult(ITEM_ID, Status.NOT_APPLICABLE, ["의존성 목록 없음"])
    problems, unknown, unpinned = [], [], []

    for p in pkgs:
        url = f"{NPM}/{quote(p.name, safe='@')}" if p.ecosystem == "npm" else (
            f"{PYPI}/{quote(p.name)}/{quote(p.version)}/json" if p.version else f"{PYPI}/{quote(p.name)}/json")
        try:
            status, data = http_json("GET", url, None)
        except Exception as e:
            unknown.append(f"{p.name}: 저장소 조회 실패 ({type(e).__name__})")
            continue
        if status == 404:
            if p.ecosystem == "PyPI" and p.version:  # 이름은 있는데 그 버전만 없을 수 있음
                s2, _ = http_json("GET", f"{PYPI}/{quote(p.name)}/json", None)
                if s2 != 404:
                    problems.append(f"{p.name}=={p.version}: PyPI에 없는 버전")
                    continue
            problems.append(f"{p.name}: {p.ecosystem} 저장소에 없는 이름 (지어낸·오타 패키지일 수 있음)")
            continue
        if status != 200:
            unknown.append(f"{p.name}: 저장소 응답 HTTP {status}")
            continue
        if p.ecosystem == "PyPI" and p.version and isinstance(data, dict):
            vulns = data.get("vulnerabilities") or []
            if vulns:
                ids = ", ".join(v.get("id", "?") for v in vulns[:3])
                problems.append(f"{p.name}=={p.version}: 알려진 취약점 {len(vulns)}건 ({ids})")
        if not p.version:
            unpinned.append(p.name)

    npm_exact = {p.name: [p.version] for p in pkgs if p.ecosystem == "npm" and p.version}
    if npm_exact:
        try:
            status, data = http_json("POST", f"{NPM}/-/npm/v1/security/advisories/bulk", npm_exact)
            if status != 200 or not isinstance(data, dict):
                unknown.append(f"npm 취약점 조회 실패 (HTTP {status})")
            else:
                for name, advisories in data.items():
                    if advisories:
                        sev = sorted({a.get("severity", "?") for a in advisories})
                        problems.append(f"{name}@{npm_exact.get(name, ['?'])[0]}: 알려진 취약점 {len(advisories)}건 "
                                        f"(심각도 {'·'.join(sev)}, 예: {advisories[0].get('title', '')[:40]})")
        except Exception as e:
            unknown.append(f"npm 취약점 조회 실패 ({type(e).__name__})")

    notes = [f"정확한 버전을 몰라 취약점 미점검: {', '.join(unpinned[:8])}"] if unpinned else []
    if problems:
        return CheckResult(ITEM_ID, Status.FAIL, problems + unknown + notes)
    if unknown:
        return CheckResult(ITEM_ID, Status.UNKNOWN, unknown + notes)
    return CheckResult(ITEM_ID, Status.PASS, [f"직접 의존성 {len(pkgs)}개: 모두 저장소에 있음, 알려진 취약점 없음"] + notes)

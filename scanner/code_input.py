"""코드 입력(④ 붙여넣기, ⑤ 공개 저장소)을 점검 항목에 넘기는 공통 형식.

- ④ 붙여넣기는 사용자가 고른 파일 몇 개뿐이라 "없는 파일"을 없다고 단정할 수 없다 (`complete=False`).
  예: lockfile을 안 붙여 넣었다고 lockfile이 없는 것은 아니다 → 13번은 확인 불가, 21번 의존성 목록 세부는 미점검.
  ⑤ 공개 저장소는 저장소 전체라 `complete=True`.
- 글자만 받는다: NUL 문자가 든 파일(바이너리)은 거절, 압축 해제 없음, 실행하지 않음.
- 원문은 점검 중 메모리에만 두고 저장하지 않는다. 결과에는 마스킹된 근거만 남긴다.
- 점검 대상에서 빼는 것: node_modules/, 빌드 결과물(dist/, build/, .next/), .git/.
  lockfile은 13번(있는지)·12번(정확한 버전)에만 쓰고 키·개인정보 검사에서는 뺀다 (패키지 주소·해시가 대부분이라 오탐만 늘어남).
"""
from __future__ import annotations

import io
import json
import stat
import zipfile
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath

MAX_FILES = 200
MAX_FILE_BYTES = 500_000
MAX_TOTAL_BYTES = 5_000_000
SKIP_DIRS = {"node_modules", "dist", "build", ".next", ".git", ".vercel", "__pycache__", ".venv", "venv"}
LOCKFILES = {"package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "bun.lock", "poetry.lock",
             "Pipfile.lock", "uv.lock", "requirements.lock"}
# zip 입력 (2026-11-26 결정: 파일 입력 = zip 또는 파일 한 장). 디스크에 풀지 않고 메모리에서 글자 파일만 읽는다.
# 기본 방어만 지금 넣는다 (CLAUDE.md 절대 규칙): 크기·개수 상한, ../·절대 경로 거절, 심볼릭 링크·암호 걸린 파일 건너뜀,
# 압축 폭탄 = 머리글 크기를 믿지 않고 파일마다 최대 MAX_FILE_BYTES+1바이트만 풀고, 읽은 합계가 MAX_ZIP_TEXT_BYTES를 넘으면 중단,
# 안쪽 zip은 풀지 않음. 그 밖의 악성 파일 대응은 런칭 전에 따로 (사용자 결정: 마지막에).
MAX_ZIP_BYTES = 20_000_000       # 올린 zip 크기
MAX_ZIP_ENTRIES = 20_000         # zip 안 항목 수 (node_modules 같은 건 읽지 않고 건너뜀)
MAX_ZIP_FILES = 1_000            # 실제로 읽는 글자 파일 수
MAX_ZIP_TEXT_BYTES = 10_000_000  # 읽는 글자 합계
# 언어 구분 (2026-11-26 .ipynb·.gs 지원): 노트북은 입력 단계에서 Python 코드로 바꾸고, 앱스 스크립트는 JS로 본다.
PY_EXT = (".py", ".ipynb")
JS_EXT = (".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".html", ".gs")
BINARY_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".zip", ".woff", ".woff2", ".ttf", ".mp4", ".mp3"}


class CodeInputError(ValueError):
    pass


@dataclass(frozen=True)
class CodeFile:
    path: str  # 저장소(또는 붙여 넣은 묶음) 안의 상대 경로, "/" 구분
    text: str

    @property
    def name(self) -> str:
        return PurePosixPath(self.path).name

    @property
    def is_lockfile(self) -> bool:
        return self.name in LOCKFILES


@dataclass
class CodeInput:
    files: list[CodeFile]
    complete: bool = False  # True = 저장소 전체(⑤), False = 붙여 넣은 일부(④)
    skipped: list[str] = field(default_factory=list)
    # `.git` 안 파일(객체·refs만, `git_history.wanted`) → 내용. 4번이 git 기록을 볼 때만 쓴다 (2026-11-27). 실행·디스크 저장 없음.
    git_files: dict[str, bytes] | None = None
    git_error: str | None = None  # `.git`이 있었지만 상한 등으로 못 읽음

    def sources(self, include_lockfiles: bool = False) -> list[tuple[str, str]]:
        return [(f.path, f.text) for f in self.files if include_lockfiles or not f.is_lockfile]

    def find(self, name: str) -> list[CodeFile]:
        return [f for f in self.files if f.name == name]


def notebook_to_code(text: str) -> str:
    """주피터·코랩 노트북(.ipynb, JSON) → Python 코드 글자.
    - 코드 칸은 그대로, `!pip`·`%pip` 같은 매직 줄은 주석으로 (Python 규칙이 문법 오류로 오해하지 않게).
    - 마크다운 칸과 **출력 칸도 주석으로 넣는다**: 노트북은 출력이 남은 채 공유되는 일이 많고, 출력에 찍힌 키도 노출이다.
    - JSON이 아니면 원문 그대로 (글자 규칙은 그래도 돈다)."""
    try:
        nb = json.loads(text)
        cells = nb["cells"] if isinstance(nb, dict) else None
    except (ValueError, KeyError, TypeError):
        return text
    if not isinstance(cells, list):
        return text

    def lines(v) -> list[str]:
        return ("".join(v) if isinstance(v, list) else str(v or "")).splitlines()

    out = []
    for n, c in enumerate(cells, 1):
        if not isinstance(c, dict):
            continue
        kind = c.get("cell_type")
        out.append(f"# %% [셀 {n}: {kind}]")
        if kind == "code":
            for ln in lines(c.get("source")):
                out.append("# " + ln if ln.lstrip().startswith(("!", "%")) else ln)
            for o in c.get("outputs") or []:
                if not isinstance(o, dict):
                    continue
                txt = o.get("text") or (o.get("data") or {}).get("text/plain") or ""
                out += ["# [출력] " + ln for ln in lines(txt)]
        else:
            out += ["# " + ln for ln in lines(c.get("source"))]
    return "\n".join(out) + "\n"


def _normalize(path: str, text: str) -> str:
    return notebook_to_code(text) if path.lower().endswith(".ipynb") else text


def _skip(path: str) -> bool:
    parts = PurePosixPath(path).parts
    return any(p in SKIP_DIRS for p in parts[:-1]) or PurePosixPath(path).suffix.lower() in BINARY_EXT


def from_pasted(files: list[tuple[str, str]]) -> CodeInput:
    """④: (파일 이름, 글자) 목록. 상한을 넘거나 바이너리면 거절한다."""
    if len(files) > MAX_FILES:
        raise CodeInputError(f"파일이 너무 많음 ({len(files)}개 > {MAX_FILES}개)")
    out, skipped, total = [], [], 0
    for path, text in files:
        path = path.replace("\\", "/").lstrip("/")
        if ".." in PurePosixPath(path).parts:
            raise CodeInputError(f"잘못된 파일 이름: {path}")
        if _skip(path):
            skipped.append(path)
            continue
        if "\x00" in text:
            raise CodeInputError(f"글자 파일이 아님: {path}")
        size = len(text.encode("utf-8"))
        if size > MAX_FILE_BYTES:
            raise CodeInputError(f"파일이 너무 큼: {path} ({size // 1000}KB)")
        total += size
        if total > MAX_TOTAL_BYTES:
            raise CodeInputError("전체 크기가 너무 큼")
        out.append(CodeFile(path, _normalize(path, text)))
    return CodeInput(out, complete=False, skipped=skipped)


def from_directory(root: str | Path) -> CodeInput:
    """⑤ 저장소 전체(이미 받아 둔 폴더)나 평가용 정답지 앱 폴더. 심볼릭 링크는 따라가지 않는다.
    폴더에 `.git` 폴더가 있으면 객체·refs 파일만 읽어 둔다 (4번 git 기록, `git` 명령은 실행하지 않음)."""
    root = Path(root)
    git_files, git_error = None, None
    git_dir = root / ".git"
    if git_dir.is_dir() and not git_dir.is_symlink():
        from scanner.git_history import GitReadError, read_dir

        try:
            git_files = read_dir(git_dir)
        except GitReadError as e:
            git_error = str(e)
    out, skipped = [], []
    for p in sorted(root.rglob("*")):
        if p.is_symlink() or not p.is_file():
            continue
        rel = p.relative_to(root).as_posix()
        if _skip(rel) or p.stat().st_size > MAX_FILE_BYTES:
            skipped.append(rel)
            continue
        raw = p.read_bytes()
        if b"\x00" in raw:
            skipped.append(rel)
            continue
        out.append(CodeFile(rel, _normalize(rel, raw.decode("utf-8", errors="replace"))))
        if len(out) > MAX_FILES:
            raise CodeInputError(f"파일이 너무 많음 (> {MAX_FILES}개)")
    return CodeInput(out, complete=True, skipped=skipped, git_files=git_files, git_error=git_error)


def _common_top(names: list[str]) -> str:
    """GitHub "Download ZIP"처럼 모든 파일이 폴더 하나 아래 있으면 그 폴더를 벗겨 저장소 맨 위로 맞춘다."""
    tops = {PurePosixPath(n).parts[0] for n in names if PurePosixPath(n).parts}
    if len(tops) == 1 and all(len(PurePosixPath(n).parts) > 1 for n in names):
        return next(iter(tops)) + "/"
    return ""


def from_zip(data: bytes) -> CodeInput:
    """zip 한 개 = 프로젝트 전체로 본다 (`complete=True`, 저장소 단위 항목 13·20·22번도 판정). 실행·디스크 저장 없음."""
    if len(data) > MAX_ZIP_BYTES:
        raise CodeInputError(f"zip이 너무 큼 ({len(data) // 1_000_000}MB > {MAX_ZIP_BYTES // 1_000_000}MB)")
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise CodeInputError("zip 파일이 아님")
    infos = zf.infolist()
    if len(infos) > MAX_ZIP_ENTRIES:
        raise CodeInputError(f"zip 안 항목이 너무 많음 ({len(infos)}개)")
    for info in infos:
        parts = PurePosixPath(info.filename.replace("\\", "/")).parts
        if info.filename.startswith(("/", "\\")) or ".." in parts or (parts and ":" in parts[0]):
            raise CodeInputError(f"잘못된 경로가 든 zip: {info.filename}")
    files = [i for i in infos if not i.is_dir()]
    top = _common_top([i.filename for i in files])
    out, skipped, total = [], [], 0
    git_files, git_error = _zip_git_files(zf, files, top)
    for info in files:
        path = info.filename.replace("\\", "/")[len(top):]
        if path.startswith(".git/"):
            continue  # 위에서 따로 읽음 (객체·refs만)
        mode = info.external_attr >> 16
        if stat.S_ISLNK(mode) or info.flag_bits & 0x1 or _skip(path):
            skipped.append(path)
            continue
        if info.file_size > MAX_FILE_BYTES:
            skipped.append(path)
            continue
        with zf.open(info) as fh:
            raw = fh.read(MAX_FILE_BYTES + 1)  # 머리글의 크기를 믿지 않고 상한까지만 읽는다
        if len(raw) > MAX_FILE_BYTES or b"\x00" in raw:
            skipped.append(path)
            continue
        total += len(raw)
        if total > MAX_ZIP_TEXT_BYTES:
            raise CodeInputError("zip 안 글자 파일 합계가 너무 큼")
        out.append(CodeFile(path, _normalize(path, raw.decode("utf-8", errors="replace"))))
        if len(out) > MAX_ZIP_FILES:
            raise CodeInputError(f"글자 파일이 너무 많음 (> {MAX_ZIP_FILES}개)")
    return CodeInput(out, complete=True, skipped=skipped, git_files=git_files, git_error=git_error)


def _zip_git_files(zf: zipfile.ZipFile, files: list, top: str) -> tuple[dict[str, bytes] | None, str | None]:
    """zip 맨 위 `.git/`의 객체·refs 파일만 메모리로 (설정·훅은 읽지 않음). 크기는 머리글을 믿지 않고 상한까지만 읽는다."""
    from scanner.git_history import MAX_GIT_FILE_BYTES, MAX_GIT_TOTAL_BYTES, wanted

    members = [(i, i.filename.replace("\\", "/")[len(top):]) for i in files]
    members = [(i, p[len(".git/"):]) for i, p in members if p.startswith(".git/")]
    if not members:
        return None, None
    out, total = {}, 0
    for info, rel in members:
        if not wanted(rel) or stat.S_ISLNK(info.external_attr >> 16) or info.flag_bits & 0x1:
            continue
        with zf.open(info) as fh:
            raw = fh.read(MAX_GIT_FILE_BYTES + 1)
        total += len(raw)
        if len(raw) > MAX_GIT_FILE_BYTES or total > MAX_GIT_TOTAL_BYTES:
            return None, "git 기록이 너무 큼"
        out[rel] = raw
    return out, None


def from_upload(filename: str, data: bytes) -> CodeInput:
    """파일 입력 하나: zip이면 프로젝트 전체, 아니면 글자 파일 한 장(④처럼 `complete=False`)."""
    if filename.lower().endswith(".zip") or data[:4] == b"PK\x03\x04":
        return from_zip(data)
    if b"\x00" in data:
        raise CodeInputError("글자 파일이 아님")
    return from_pasted([(PurePosixPath(filename.replace("\\", "/")).name or "upload.txt",
                         data.decode("utf-8", errors="replace"))])

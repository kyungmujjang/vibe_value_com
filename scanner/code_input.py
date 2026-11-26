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

from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath

MAX_FILES = 200
MAX_FILE_BYTES = 500_000
MAX_TOTAL_BYTES = 5_000_000
SKIP_DIRS = {"node_modules", "dist", "build", ".next", ".git", ".vercel", "__pycache__", ".venv", "venv"}
LOCKFILES = {"package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "bun.lock", "poetry.lock",
             "Pipfile.lock", "uv.lock", "requirements.lock"}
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

    def sources(self, include_lockfiles: bool = False) -> list[tuple[str, str]]:
        return [(f.path, f.text) for f in self.files if include_lockfiles or not f.is_lockfile]

    def find(self, name: str) -> list[CodeFile]:
        return [f for f in self.files if f.name == name]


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
        out.append(CodeFile(path, text))
    return CodeInput(out, complete=False, skipped=skipped)


def from_directory(root: str | Path) -> CodeInput:
    """⑤ 저장소 전체(이미 받아 둔 폴더)나 평가용 정답지 앱 폴더. 심볼릭 링크는 따라가지 않는다."""
    root = Path(root)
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
        out.append(CodeFile(rel, raw.decode("utf-8", errors="replace")))
        if len(out) > MAX_FILES:
            raise CodeInputError(f"파일이 너무 많음 (> {MAX_FILES}개)")
    return CodeInput(out, complete=True, skipped=skipped)

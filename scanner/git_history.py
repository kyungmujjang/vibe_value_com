"""git 기록 읽기 (4번 항목용, 2026-11-27). `git` 명령을 실행하지 않고, 디스크에 풀지 않고, `.git` 안의 파일 글자만 메모리에서 읽는다.

왜 직접 읽나: 업로드한 zip 안의 `.git`은 신뢰할 수 없는 입력이다. `git` 명령은 저장소 설정(`.git/config`의 core.fsmonitor·
core.pager·diff 외부 명령 등)을 따라 명령을 실행할 수 있다. 여기서는 설정 파일을 아예 읽지 않는다.

읽는 것: `HEAD`, `refs/**`, `packed-refs`, `objects/xx/…`(낱개 객체), `objects/pack/*.pack`(묶음). 그 밖의 파일(config·hooks·index)은 무시.
상한(압축 폭탄·지연 공격 대비): 파일 크기, 풀어 낸 글자 합계, 객체 수, delta 사슬 깊이, 커밋 수. 넘으면 `GitReadError` → 확인 불가.
걷는 범위: refs·HEAD에서 닿는 커밋만 (push·공유되는 기록). refs를 못 읽으면 남아 있는 커밋 전부.
"""
from __future__ import annotations

import re
import zlib
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath

MAX_GIT_FILE_BYTES = 25_000_000   # .git 안 파일 하나 (묶음 파일은 이미 압축돼 있어 zip 상한 20MB와 비슷)
MAX_GIT_TOTAL_BYTES = 40_000_000  # 읽는 .git 파일 합계
MAX_INFLATED = 150_000_000        # 풀어 낸 객체 글자 합계
MAX_OBJECTS = 200_000
MAX_DELTA_DEPTH = 60
MAX_COMMITS = 3_000
MAX_BLOB_BYTES = 500_000          # 이보다 큰 파일 내용은 검사하지 않음 (code_input.MAX_FILE_BYTES와 같음)
CHUNK = 65_536

_TYPES = {1: "commit", 2: "tree", 3: "blob", 4: "tag"}
_SHA = re.compile(rb"^[0-9a-f]{40}$")


class GitReadError(ValueError):
    pass


def wanted(rel: str) -> bool:
    """`.git` 안에서 읽을 파일만 (설정·훅·index는 읽지 않음)."""
    if rel in ("HEAD", "packed-refs"):
        return True
    parts = PurePosixPath(rel).parts
    if not parts:
        return False
    if parts[0] == "refs":
        return True
    if parts[0] == "objects":
        if len(parts) == 3 and re.fullmatch(r"[0-9a-f]{2}", parts[1]) and re.fullmatch(r"[0-9a-f]{38}", parts[2]):
            return True
        return len(parts) == 3 and parts[1] == "pack" and parts[2].endswith(".pack")
    return False


@dataclass
class _Budget:
    inflated: int = 0
    objects: int = 0

    def add(self, n: int) -> None:
        self.inflated += n
        if self.inflated > MAX_INFLATED:
            raise GitReadError("git 기록이 너무 큼 (풀어 낸 크기 상한)")


def _inflate(buf: memoryview, pos: int, limit: int, budget: _Budget, keep: bool = True) -> tuple[bytes, int]:
    """pos부터 zlib 흐름 하나를 푼다 → (내용, 흐름 다음 위치). keep=False면 내용은 버리고 위치만 (큰 파일 건너뛰기).
    한 번에 풀어 내는 양을 묶어 둬서 압축 폭탄도 조금씩만 메모리에 올라온다 (합계는 `budget`)."""
    d = zlib.decompressobj()
    out, total, start = [], 0, pos
    try:
        while not d.eof:
            if pos >= len(buf):
                raise GitReadError("묶음 파일이 중간에 끊김")
            chunk = bytes(buf[pos:pos + CHUNK])
            pos += len(chunk)
            data = d.decompress(chunk, CHUNK * 16)
            while True:
                total += len(data)
                budget.add(len(data))
                if keep:
                    if total > limit:
                        raise GitReadError("객체 크기가 머리글과 다름")
                    out.append(data)
                if d.eof or not d.unconsumed_tail:
                    break
                data = d.decompress(d.unconsumed_tail, CHUNK * 16)
    except zlib.error:
        raise GitReadError("깨진 압축 객체")
    return b"".join(out), pos - len(d.unused_data)


def _delta_size(data: bytes, i: int) -> tuple[int, int]:
    size = shift = 0
    while True:
        if i >= len(data):
            raise GitReadError("깨진 delta")
        b = data[i]
        i += 1
        size |= (b & 0x7F) << shift
        shift += 7
        if not b & 0x80:
            return size, i


def _apply_delta(base: bytes, delta: bytes) -> bytes:
    src, i = _delta_size(delta, 0)
    dst, i = _delta_size(delta, i)
    if src != len(base) or dst > MAX_INFLATED:
        raise GitReadError("delta 기준 크기가 다름")
    out = bytearray()
    while i < len(delta):
        op = delta[i]
        i += 1
        if op & 0x80:
            off = size = 0
            for k in range(4):
                if op & (1 << k):
                    off |= delta[i] << (8 * k)
                    i += 1
            for k in range(3):
                if op & (1 << (4 + k)):
                    size |= delta[i] << (8 * k)
                    i += 1
            size = size or 0x10000
            if off + size > len(base):
                raise GitReadError("delta가 기준 밖을 가리킴")
            out += base[off:off + size]
        elif op:
            out += delta[i:i + op]
            i += op
        else:
            raise GitReadError("깨진 delta 명령")
        if len(out) > dst:
            raise GitReadError("delta 결과가 너무 큼")
    if len(out) != dst:
        raise GitReadError("delta 결과 크기가 다름")
    return bytes(out)


def _sha(kind: str, data: bytes) -> str:
    import hashlib

    return hashlib.sha1(f"{kind} {len(data)}\0".encode() + data).hexdigest()


@dataclass
class ObjectStore:
    objects: dict[str, tuple[str, bytes | None]] = field(default_factory=dict)  # sha → (종류, 내용). 내용 None = 너무 커서 버림
    refs: list[str] = field(default_factory=list)

    def get(self, sha: str) -> tuple[str, bytes | None] | None:
        return self.objects.get(sha)


def _read_pack(data: bytes, store: ObjectStore, budget: _Budget) -> None:
    try:
        _read_pack_inner(data, store, budget)
    except IndexError:  # 머리글이 묶음 끝을 넘어 가리킴 (잘린·조작된 파일)
        raise GitReadError("묶음 파일이 중간에 끊김")


def _read_pack_inner(data: bytes, store: ObjectStore, budget: _Budget) -> None:
    if data[:4] != b"PACK" or int.from_bytes(data[4:8], "big") not in (2, 3):
        raise GitReadError("묶음 파일 형식이 아님")
    count = int.from_bytes(data[8:12], "big")
    budget.objects += count
    if budget.objects > MAX_OBJECTS:
        raise GitReadError("git 객체가 너무 많음")
    buf = memoryview(data)
    pos = 12
    raw: dict[int, tuple[int, object, bytes | None, int]] = {}  # 위치 → (종류 번호, 기준, 내용, 크기)
    for _ in range(count):
        at = pos
        b = data[pos]
        pos += 1
        kind, size, shift = (b >> 4) & 7, b & 15, 4
        while b & 0x80:
            b = data[pos]
            pos += 1
            size |= (b & 0x7F) << shift
            shift += 7
        base: object = None
        if kind == 6:  # 같은 묶음 안 앞쪽 객체 기준 delta
            b = data[pos]
            pos += 1
            off = b & 0x7F
            while b & 0x80:
                b = data[pos]
                pos += 1
                off = ((off + 1) << 7) | (b & 0x7F)
            base = at - off
        elif kind == 7:  # sha로 가리키는 기준
            base = bytes(data[pos:pos + 20]).hex()
            pos += 20
        elif kind not in _TYPES:
            raise GitReadError("모르는 객체 종류")
        keep = not (kind == 3 and size > MAX_BLOB_BYTES)
        body, pos = _inflate(buf, pos, size, budget, keep=keep)
        raw[at] = (kind, base, body if keep else None, size)

    resolved: dict[int, tuple[str, bytes | None]] = {}
    sha_at: dict[str, int] = {}

    class _Missing(Exception):
        pass

    def resolve(at: int, depth: int = 0) -> tuple[str, bytes | None]:
        if at in resolved:
            return resolved[at]
        if depth > MAX_DELTA_DEPTH:
            raise GitReadError("delta 사슬이 너무 깊음")
        kind, base, body, _size = raw[at]
        if kind in _TYPES:
            res = (_TYPES[kind], body)
        else:
            if isinstance(base, int):
                if base not in raw:
                    raise GitReadError("delta 기준을 못 찾음")
                bkind, bbody = resolve(base, depth + 1)
            elif base in sha_at:
                bkind, bbody = resolve(sha_at[base], depth + 1)
            elif base in store.objects:
                bkind, bbody = store.objects[base]
            else:
                raise _Missing()
            if bbody is None or body is None:
                res = (bkind, None)
            else:
                full = _apply_delta(bbody, body)
                budget.add(len(full))
                res = (bkind, None if bkind == "blob" and len(full) > MAX_BLOB_BYTES else full)
        resolved[at] = res
        return res

    pending = list(raw)
    while pending:  # sha로 가리키는 기준(REF_DELTA)이 뒤쪽에 있으면 다음 바퀴에
        left = []
        for at in pending:
            try:
                kind, body = resolve(at)
            except _Missing:
                left.append(at)
                continue
            if body is not None:
                sha = _sha(kind, body)
                sha_at[sha] = at
                store.objects[sha] = (kind, body)
        if len(left) == len(pending):
            raise GitReadError("delta 기준 객체가 없음 (얕은 복사본일 수 있음)")
        pending = left


def _parse_refs(files: dict[str, bytes]) -> list[str]:
    shas = []
    for rel, data in files.items():
        if rel.startswith("refs/") and _SHA.match(data.strip()):
            shas.append(data.strip().decode())
    for line in files.get("packed-refs", b"").splitlines():
        sha = line[:40]
        if _SHA.match(sha):
            shas.append(sha.decode())
        elif line.startswith(b"^") and _SHA.match(line[1:41]):
            shas.append(line[1:41].decode())
    head = files.get("HEAD", b"").strip()
    if _SHA.match(head):
        shas.insert(0, head.decode())
    elif head.startswith(b"ref: "):
        target = files.get(head[5:].decode(errors="replace"))
        if target and _SHA.match(target.strip()):
            shas.insert(0, target.strip().decode())
        else:
            for line in files.get("packed-refs", b"").splitlines():
                if line[41:].strip() == head[5:] and _SHA.match(line[:40]):
                    shas.insert(0, line[:40].decode())
    return list(dict.fromkeys(shas))


def load(files: dict[str, bytes]) -> ObjectStore:
    """`.git` 안 상대 경로 → 내용. `wanted()`로 거른 것만 넘긴다."""
    budget = _Budget()
    store = ObjectStore()
    for rel, data in files.items():
        parts = PurePosixPath(rel).parts
        if len(parts) == 3 and parts[0] == "objects" and parts[1] != "pack":
            budget.objects += 1
            if budget.objects > MAX_OBJECTS:
                raise GitReadError("git 객체가 너무 많음")
            body, _ = _inflate(memoryview(data), 0, MAX_INFLATED, budget)
            head, _, content = body.partition(b"\0")
            kind = head.split(b" ")[0].decode(errors="replace")
            if kind not in _TYPES.values():
                raise GitReadError("모르는 객체 종류")
            store.objects[parts[1] + parts[2]] = (kind, content if not (kind == "blob" and len(content) > MAX_BLOB_BYTES) else None)
    for rel, data in files.items():
        if rel.startswith("objects/pack/") and rel.endswith(".pack"):
            _read_pack(data, store, budget)
    store.refs = _parse_refs(files)
    return store


@dataclass
class Blob:
    sha: str
    path: str
    commit: str  # 이 내용이 처음 보인 커밋(걷는 순서 기준, 짧은 sha)


@dataclass
class History:
    commits: int
    blobs: list[Blob]            # 서로 다른 파일 내용 (같은 내용은 한 번)
    head_blobs: set[str]         # 지금(HEAD) 파일들의 내용 sha
    texts: dict[str, bytes]      # blob sha → 내용
    truncated: bool = False      # 커밋 상한에 걸림


def _commit_links(body: bytes) -> tuple[str | None, list[str]]:
    tree, parents = None, []
    for line in body.split(b"\n"):
        if not line:
            break
        if line.startswith(b"tree ") and _SHA.match(line[5:45]):
            tree = line[5:45].decode()
        elif line.startswith(b"parent ") and _SHA.match(line[7:47]):
            parents.append(line[7:47].decode())
    return tree, parents


def _tree_entries(body: bytes):
    i = 0
    while i < len(body):
        sp = body.find(b" ", i)
        nul = body.find(b"\0", sp)
        if sp < 0 or nul < 0 or nul + 21 > len(body):
            raise GitReadError("깨진 tree 객체")
        mode, name = body[i:sp], body[sp + 1:nul].decode("utf-8", errors="replace")
        sha = body[nul + 1:nul + 21].hex()
        i = nul + 21
        yield mode, name, sha


def walk(store: ObjectStore) -> History:
    starts = [s for s in store.refs if (store.get(s) or ("", None))[0] in ("commit", "tag")]
    # tag 객체는 가리키는 대상으로
    commits_from = []
    for s in starts:
        kind, body = store.get(s) or ("", None)
        if kind == "tag" and body:
            m = re.match(rb"object ([0-9a-f]{40})", body)
            if m:
                commits_from.append(m.group(1).decode())
        else:
            commits_from.append(s)
    if not commits_from:  # refs를 못 읽으면 남은 커밋 전부
        commits_from = [s for s, (k, _) in store.objects.items() if k == "commit"]
    seen_commits: set[str] = set()
    seen_trees: set[str] = set()
    seen_blobs: dict[str, Blob] = {}
    queue = list(dict.fromkeys(commits_from))
    head_blobs: set[str] = set()
    truncated = False
    first = True
    while queue:
        c = queue.pop(0)
        if c in seen_commits:
            continue
        if len(seen_commits) >= MAX_COMMITS:
            truncated = True
            break
        seen_commits.add(c)
        kind, body = store.get(c) or ("", None)
        if kind != "commit" or body is None:
            continue
        tree, parents = _commit_links(body)
        queue += parents
        if tree is None:
            continue
        stack = [(tree, "")]
        while stack:
            t, prefix = stack.pop()
            if not first and t in seen_trees:
                continue
            seen_trees.add(t)
            tkind, tbody = store.get(t) or ("", None)
            if tkind != "tree" or tbody is None:
                continue
            for mode, name, sha in _tree_entries(tbody):
                path = f"{prefix}{name}"
                if mode == b"40000":
                    stack.append((sha, path + "/"))
                elif mode in (b"100644", b"100755"):
                    if first:
                        head_blobs.add(sha)
                    if sha not in seen_blobs:
                        seen_blobs[sha] = Blob(sha, path, c[:7])
                # 120000(심볼릭 링크)·160000(하위 모듈)은 무시
        first = False
    texts = {}
    for sha in seen_blobs:
        kind, body = store.get(sha) or ("", None)
        if kind == "blob" and body is not None and b"\0" not in body[:8000]:
            texts[sha] = body
    return History(len(seen_commits), list(seen_blobs.values()), head_blobs, texts, truncated)


def read_dir(git_dir: Path) -> dict[str, bytes]:
    """디스크의 `.git` 폴더 (⑤ 서버가 직접 받은 복사본·평가용). 심볼릭 링크는 따라가지 않는다."""
    out, total = {}, 0
    for p in sorted(git_dir.rglob("*")):
        if p.is_symlink() or not p.is_file():
            continue
        rel = p.relative_to(git_dir).as_posix()
        if not wanted(rel):
            continue
        size = p.stat().st_size
        if size > MAX_GIT_FILE_BYTES:
            raise GitReadError("git 기록 파일이 너무 큼")
        total += size
        if total > MAX_GIT_TOTAL_BYTES:
            raise GitReadError("git 기록이 너무 큼")
        out[rel] = p.read_bytes()
    return out

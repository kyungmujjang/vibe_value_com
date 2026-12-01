"""4번 git 기록 (2026-11-27). 테스트용 저장소는 `git` 명령으로 만들지만(믿을 수 있는 입력), 스캐너는 `git`을 실행하지 않는다.
가짜 키는 실행 중 조각을 이어 만든다 (저장소에 키 모양 글자를 남기지 않음)."""
import io
import os
import subprocess
import zipfile
import zlib

import pytest

from scanner import code_checks, git_history, quick
from scanner.checks import check_04_secret_files as c04
from scanner.code_input import from_directory, from_zip
from scanner.result import Status

KEY = "sk" + "-proj-" + "Fa" + "Ke" * 14 + "x9"
ENV = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t",
       "GIT_COMMITTER_EMAIL": "t@example.com", "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}


def git(repo, *args):
    subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True, env=ENV)


def commit(repo, files, msg="c", rm=()):
    for name, text in files.items():
        p = repo / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")
    for name in rm:
        git(repo, "rm", "-q", name)
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", msg)


@pytest.fixture
def repo(tmp_path):
    r = tmp_path / "proj"
    r.mkdir()
    git(r, "init", "-q", "-b", "main")
    return r


def zip_dir(root):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(root.rglob("*")):
            if p.is_file():
                z.write(p, "proj/" + p.relative_to(root).as_posix())
    return buf.getvalue()


def test_removed_key_is_found_in_history_with_masked_value(repo):
    commit(repo, {"app.py": f'KEY = "{KEY}"\nprint(1)\n'})
    commit(repo, {"app.py": 'import os\nKEY = os.environ["OPENAI_API_KEY"]\nprint(1)\n'})
    r = c04.check(from_directory(repo))
    assert r.status is Status.FAIL
    text = " ".join(r.evidence)
    assert "지금 파일에는 없지만 git 기록에 남은 키" in text and "app.py" in text and "커밋 " in text
    assert KEY not in text and KEY[:10] in text


def test_key_still_in_current_file_is_left_to_item_1(repo):
    commit(repo, {"app.py": f'KEY = "{KEY}"\n'})
    commit(repo, {"app.py": f'KEY = "{KEY}"\nprint(2)\n'})  # 옛 내용에도 있지만 지금도 있음 → 1번이 잡음
    r = c04.check(from_directory(repo))
    assert r.status is Status.PASS and "커밋 2개" in r.evidence[1]
    assert code_checks.run(from_directory(repo))[0].status is Status.FAIL  # 1번


def test_env_committed_then_removed_fails(repo):
    commit(repo, {".env": "OPENAI_API_KEY=abc123realvalue\nDEBUG=true\n", "app.py": "print(1)\n"})
    commit(repo, {".gitignore": ".env\n"}, rm=[".env"])
    r = c04.check(from_directory(repo))
    assert r.status is Status.FAIL and ".env: 값이 채워진 비밀값 파일이 git 기록에 들어감" in r.evidence[0]
    assert "OPENAI_API_KEY" in r.evidence[0] and "abc123" not in " ".join(r.evidence)


def test_env_example_and_placeholder_env_not_failed(repo):
    commit(repo, {".env.example": "OPENAI_API_KEY=sk-...\n", ".env": "OPENAI_API_KEY=your_key_here\n"})
    assert c04.check(from_directory(repo)).status is Status.PASS


def test_packed_repo_with_deltas_gives_same_result(repo):
    body = "".join(f"line {i} = {i * 7}\n" for i in range(400))
    commit(repo, {"big.py": body + f'KEY = "{KEY}"\n'})
    for n in range(5):  # 비슷한 내용이 쌓여 묶음 파일에서 delta가 됨
        commit(repo, {"big.py": body + f"# edit {n}\n"})
    git(repo, "gc", "-q", "--aggressive")
    assert list((repo / ".git" / "objects" / "pack").glob("*.pack"))
    r = c04.check(from_directory(repo))
    assert r.status is Status.FAIL and "커밋 6개" in r.evidence[-1]


def test_all_objects_match_git(repo):
    for n in range(4):
        commit(repo, {"a.txt": "x" * 300 + str(n), f"d/{n}.py": f"v={n}\n"})
    git(repo, "gc", "-q")
    store = git_history.load(git_history.read_dir(repo / ".git"))
    listed = subprocess.run(["git", "-C", str(repo), "rev-list", "--objects", "--all"], capture_output=True, text=True,
                            env=ENV).stdout.split()
    shas = [s for s in listed if len(s) == 40]
    for sha in shas:
        kind, body = store.objects[sha]
        real = subprocess.run(["git", "-C", str(repo), "cat-file", kind, sha], capture_output=True, env=ENV).stdout
        assert body == real


def test_zip_with_git_folder_and_hostile_config_is_read_without_running_git(repo, tmp_path):
    commit(repo, {"app.py": f'KEY = "{KEY}"\n'})
    commit(repo, {"app.py": "print(1)\n"})
    marker = tmp_path / "pwned"
    (repo / ".git" / "config").write_text(f"[core]\n\tfsmonitor = touch {marker}\n\tpager = touch {marker}\n")
    hook = repo / ".git" / "hooks" / "post-checkout"
    hook.write_text(f"#!/bin/sh\ntouch {marker}\n")
    code = from_zip(zip_dir(repo))
    assert code.git_files and not any(k in ("config",) or k.startswith("hooks/") for k in code.git_files)
    assert not any(f.path.startswith(".git/") for f in code.files)
    assert c04.check(code).status is Status.FAIL
    assert not marker.exists()


def test_free_scan_reads_history_too(repo):  # 2026-12-01: 무료도 git 기록을 봄 (브라우저판 lib/check/git.ts)
    commit(repo, {"app.py": f'KEY = "{KEY}"\n'})
    commit(repo, {"app.py": "print(1)\n"})
    r = next(x for x in quick.code_results(from_directory(repo)) if x.item_id == 4)
    assert r.status is Status.FAIL and KEY not in " ".join(r.evidence)


def test_history_key_with_same_prefix_as_current_key_is_found(repo):
    """가린 값(앞 10자)이 같아도 다른 키면 옛 키로 찾음 (지문 비교, 2026-12-01)."""
    other = KEY[:-4] + "ZZZZ"
    commit(repo, {"app.py": f'KEY = "{other}"\n'})
    commit(repo, {"app.py": f'KEY = "{KEY}"\n'})
    r = c04.check(from_directory(repo))
    assert r.status is Status.FAIL and any("git 기록에 남은 키" in e for e in r.evidence)


def test_no_git_folder_not_checked(tmp_path):
    (tmp_path / "a.py").write_text("print(1)\n")
    r = c04.check(from_directory(tmp_path))
    assert r.status is Status.NOT_CHECKED and ".git" in r.evidence[0]


def test_corrupt_pack_is_unknown(repo):
    commit(repo, {"a.py": "print(1)\n"})
    git(repo, "gc", "-q")
    code = from_directory(repo)
    name = next(k for k in code.git_files if k.endswith(".pack"))
    code.git_files[name] = code.git_files[name][:40]
    assert c04.check(code).status is Status.UNKNOWN


def test_inflate_bomb_stops_at_budget(monkeypatch, repo):
    commit(repo, {"a.py": "print(1)\n"})
    code = from_directory(repo)
    bomb = zlib.compress(b"blob 3000000\0" + b"\0" * 3_000_000)
    code.git_files["objects/ab/" + "c" * 38] = bomb
    monkeypatch.setattr(git_history, "MAX_INFLATED", 1_000_000)
    r = c04.check(code)
    assert r.status is Status.UNKNOWN and "너무 큼" in r.evidence[0]


def test_wanted_only_objects_and_refs():
    assert git_history.wanted("HEAD") and git_history.wanted("refs/heads/main") and git_history.wanted("packed-refs")
    assert git_history.wanted("objects/ab/" + "c" * 38) and git_history.wanted("objects/pack/pack-1.pack")
    for rel in ("config", "hooks/pre-commit", "index", "objects/info/alternates", "objects/pack/pack-1.idx", "logs/HEAD"):
        assert not git_history.wanted(rel)

"""30번(에러 삼키기) + 무료 10가지(2026-11-27) + HTML 파일 한 장의 23·24번. 인터넷 없이 돈다."""
import pytest

from scanner import code_checks, quick
from scanner.checks import check_30_swallowed_errors as c30
from scanner.code_input import from_pasted
from scanner.result import Status

F, P = Status.FAIL, Status.PASS


def run30(name, text):
    return c30.check(from_pasted([(name, text)]))


@pytest.mark.parametrize("name, text", [
    ("a.py", "import requests\ntry:\n    r = requests.get(URL)\nexcept:\n    pass\n"),
    ("a.py", "try:\n    open('log.txt', 'a').write(x)\nexcept Exception as e: pass\n"),
    ("a.py", "def save():\n    try:\n        cur.execute(sql)\n        db.commit()\n    except BaseException:\n        ...\n"),
    ("a.js", "async function load(){ try { const r = await fetch('/api'); } catch (e) {} }"),
    ("a.ts", "try {\n  await supabase.from('memos').insert(row)\n} catch {\n}\n"),
    ("Code.gs", "function f(){ try { UrlFetchApp.fetch(u) } catch (err) { } }"),
])
def test_swallowed_io_errors_fail(name, text):
    r = run30(name, text)
    assert r.status is F and r.evidence[0].startswith(f"{name}:")


@pytest.mark.parametrize("name, text, why", [
    ("a.py", "try:\n    r = requests.get(URL)\nexcept requests.Timeout:\n    pass\n", "예외를 콕 집음"),
    ("a.py", "try:\n    os.remove(tmp)\nexcept FileNotFoundError:\n    pass\n", "예외를 콕 집음"),
    ("a.py", "try:\n    r = requests.get(URL)\nexcept Exception:\n    # 오프라인이면 다음 주기에 다시 시도\n    pass\n", "이유 주석"),
    ("a.py", "try:\n    r = requests.get(URL)\nexcept Exception:  # 다음 주기에 다시\n    pass\n", "except 줄의 이유 주석"),
    ("a.py", "try:\n    x = int(s)\nexcept:\n    pass\n", "바깥 작업 아님"),
    ("a.py", "try:\n    r = requests.get(URL)\nexcept Exception as e:\n    print('실패', e)\n", "알림이 있음"),
    ("a.js", "try { localStorage.setItem('k', v) } catch (e) {}", "바깥 작업 아님"),
    ("a.js", "fetch(u).catch(() => {})", "promise 빈 catch는 의도를 가릴 수 없어 뺌"),
    ("a.js", "try { await fetch(u) } catch (e) { /* 오프라인이면 무시 */ }", "이유 주석"),
    ("a.js", "try { await fetch(u) } catch (e) { showError(e) }", "알림이 있음"),
])
def test_intentional_or_handled_pass(name, text, why):
    assert run30(name, text).status is P, why


def test_no_code_files_not_checked():
    assert run30("README.md", "# hi").status is Status.NOT_CHECKED


def test_evidence_capped():
    text = "\n".join(f"try:\n    requests.get(u{i})\nexcept:\n    pass" for i in range(8))
    r = run30("a.py", text)
    assert len(r.evidence) == c30.MAX_EVIDENCE + 1 and r.evidence[-1] == "그 밖에 3곳"


# --- 무료 10가지 ---

def test_free_ten_definition():
    # 2026-11-29: 23 무료판 뺌, 20(README)은 zip일 때 실행 안정성 보너스 칸. 22(LICENSE)는 여전히 빠짐
    assert len(quick.FREE_ITEMS) == 20 and set(quick.FREE_ITEMS) <= set(quick.FREE_TITLES)
    assert set(quick.QUICK_URL_ITEMS) == {1, 2, 3, 14, 15, 17, 24, 26, 31}
    assert 23 not in quick.FREE_ITEMS and 22 not in quick.FREE_ITEMS


def test_python_script_gets_eight_items_no_html_items():
    res = quick.code_results(from_pasted([("a.py", "print(1)\n")]))
    assert sorted(r.item_id for r in res) == [1, 2, 3, 4, 5, 8, 9, 11, 19, 21, 29, 30, 31]  # 붙여넣기라 13번(lockfile)은 빠짐


GAME = """<!doctype html><html><head><title>Vite App</title></head><body>
<script>
async function ask(q){ return fetch("https://api.openai.com/v1/chat/completions", {method: "POST", body: q}); }
function wipe(){ for (const f of files) { } }
</script></body></html>"""


def test_single_html_file_gets_24_and_is_judged_as_whole_program():
    code = from_pasted([("game.html", GAME)])
    res = {r.item_id: r for r in quick.code_results(code)}
    assert set(res) == {1, 2, 3, 4, 5, 8, 9, 11, 19, 21, 29, 30, 31, 24}  # 23 무료판은 뺌 (2026-11-29)
    assert res[24].status is F and "Vite App" in res[24].evidence[0]
    assert res[5].status is F  # HTML 한 장 = 프로그램 전부 → 비용 제한 없음을 무료에서 판정


def test_html_loading_local_script_is_not_whole_program():
    code = from_pasted([("index.html", GAME.replace("<script>", '<script src="app.js"></script><script>'))])
    res = {r.item_id: r for r in quick.code_results(code)}
    assert res[5].status is Status.NOT_CHECKED  # app.js에 제한이 있을 수 있음


def test_paid_code_scan_finds_what_free_finds():
    code = from_pasted([("game.html", GAME + "\n<script>try { await fetch(u) } catch (e) {}</script>")])
    free = {r.item_id: r.status for r in quick.code_results(code)}
    paid = {r.item_id: r.status for r in code_checks.run(code)}
    for i, s in free.items():
        if s is F and i not in (5, 11):  # 5·11은 유료에서 AI 판정 — paid 없이 돌린 run은 미점검
            assert paid[i] is F, i

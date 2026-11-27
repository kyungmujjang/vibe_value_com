"""2026-11-27 실제 앱(ridm.ai)에서 나온 버그 두 개의 재발 방지. 인터넷 없이 돈다.
1) 화면을 수십 개 JS로 나눈 앱을 하나씩 받다가 무료 점검 마감에 걸림 → 한 단계의 파일을 동시에 받음 (순서는 그대로).
2) 헤더에 charset이 없으면 한글이 깨짐 → 헤더 → <meta charset> → UTF-8.
"""
import threading
import time

from scanner import quick
from scanner.collect import FETCH_WORKERS, collect_static
from scanner.http import body_encoding

SITE = "https://spa.example/"
N = 27


def spa_fetch(delay=0.3):
    active, peak, lock = [0], [0], threading.Lock()
    html = '<html><head><title>앱</title><meta name="viewport" content="x"></head><script type="module" src="/assets/index.js"></script></html>'
    index = "".join(f'import("./Page{i}.js");' for i in range(N))

    def fetch(u):
        with lock:
            active[0] += 1
            peak[0] = max(peak[0], active[0])
        try:
            time.sleep(delay)
            if u == SITE:
                return html
            if u.endswith("index.js"):
                return index
            return f"export const page = {u.rsplit('Page', 1)[-1][:-3]};"
        finally:
            with lock:
                active[0] -= 1
    return fetch, peak


def test_many_chunks_are_fetched_in_parallel_and_order_is_stable():
    fetch, peak = spa_fetch(delay=0.05)
    a = collect_static(SITE, fetch)
    b = collect_static(SITE, spa_fetch(delay=0.05)[0])
    assert len(a.sources) == N + 2 and not a.problems
    assert [u for u, _ in a.sources] == [u for u, _ in b.sources]  # 같은 사이트 → 같은 순서
    assert 1 < peak[0] <= FETCH_WORKERS


def test_quick_scan_finishes_big_spa_within_deadline():
    fetch, _ = spa_fetch(delay=0.3)  # 하나씩이면 29 × 0.3 = 8.7초 → 마감(9초) 근처
    t = time.monotonic()
    res = {r.item_id: r for r in quick.url_results(SITE, fetch=fetch, request=lambda u: (_ for _ in ()).throw(OSError()))}
    assert time.monotonic() - t < 4
    assert all(res[i].status.value == "통과" for i in (1, 2, 3)), [res[i] for i in (1, 2, 3)]
    assert not any("수집 실패" in e for i in (1, 2, 3) for e in res[i].evidence)


def test_body_encoding_order():
    assert body_encoding("text/html", '<meta charset="UTF-8">'.encode()) == "UTF-8"
    assert body_encoding("text/html; charset=euc-kr", b'<meta charset="UTF-8">') == "euc-kr"  # 헤더가 먼저
    assert body_encoding("text/html", b'<meta http-equiv="Content-Type" content="text/html; charset=EUC-KR">') == "EUC-KR"
    assert body_encoding("", b"no meta") == "utf-8"  # 없으면 UTF-8 (ISO-8859-1이 아님)
    assert "리듬".encode().decode(body_encoding("text/html", b"")) == "리듬"

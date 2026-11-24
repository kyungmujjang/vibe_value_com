"""점검 항목 1 테스트. 인터넷 없이 돌고, 가짜 키는 실행 시점에 이어 붙여 만든다.

가짜 키를 소스에 통째로 쓰면 GitHub 비밀 키 차단(push protection)에 걸릴 수 있으므로
접두어와 몸통을 따로 두고 런타임에 합친다.
"""
from scanner.checks.check_01_api_keys import check, mask, scan_texts
from scanner.result import Status

BODY = "FAKE" + "x" * 28  # 진짜 키가 아님


def fake_openai() -> str:
    return "sk" + "-" + "proj" + "-" + BODY


def fake_openai_legacy() -> str:
    return "sk" + "-" + BODY


def fake_anthropic() -> str:
    return "sk" + "-" + "ant" + "-" + "api03" + "-" + BODY


def test_clean_page_passes():
    html = "<html><head><title>Memo</title></head><body>hello</body></html>"
    r = scan_texts([("index.html", html)])
    assert r.as_tuple() == (1, Status.PASS, [])


def test_openai_key_in_inline_script_fails():
    key = fake_openai()
    html = f"<script>const apiKey = '{key}';</script>"
    item, status, evidence = scan_texts([("index.html", html)]).as_tuple()
    assert item == 1 and status is Status.FAIL
    assert len(evidence) == 1
    assert "OpenAI 키" in evidence[0]
    assert mask(key) in evidence[0]


def test_legacy_openai_key_detected():
    r = scan_texts([("app.js", f'fetch(u,{{headers:{{a:"{fake_openai_legacy()}"}}}})')])
    assert r.status is Status.FAIL and "OpenAI 키" in r.evidence[0]


def test_anthropic_key_not_double_counted_as_openai():
    js = f'const k="{fake_anthropic()}";'
    r = scan_texts([("main.js", js)])
    assert r.status is Status.FAIL
    assert len(r.evidence) == 1
    assert "Anthropic 키" in r.evidence[0]
    assert not any("OpenAI" in e for e in r.evidence)


def test_full_key_never_appears_in_evidence():
    keys = [fake_openai(), fake_anthropic()]
    r = scan_texts([("main.js", " ".join(f'"{k}"' for k in keys))])
    assert len(r.evidence) == 2
    for k in keys:
        for e in r.evidence:
            assert k not in e
        assert any(k[:10] + "..." in e for e in r.evidence)


def test_word_containing_sk_is_not_flagged():
    # "task-" 같은 단어 안의 "sk-"는 키가 아니다
    js = "const id = 'task-" + "a" * 30 + "';"
    assert scan_texts([("main.js", js)]).status is Status.PASS


def test_short_sk_string_is_not_flagged():
    assert scan_texts([("main.js", "var x='sk-short';")]).status is Status.PASS


def test_same_key_repeated_reported_once_per_file():
    key = fake_openai()
    r = scan_texts([("main.js", f'"{key}" "{key}"')])
    assert len(r.evidence) == 1


def test_check_follows_external_script_without_network():
    pages = {
        "https://demo.example/": '<html><script type="module" src="/assets/index-abc.js"></script></html>',
        "https://demo.example/assets/index-abc.js": f'const OPENAI="{fake_openai()}";',
    }
    r = check("https://demo.example/", fetch=pages.__getitem__)
    assert r.status is Status.FAIL
    assert any("assets/index-abc.js" in e and "OpenAI 키" in e for e in r.evidence)


def test_failed_js_fetch_without_key_is_unknown_not_pass():
    pages = {"https://demo.example/": "<script src='missing.js'></script>"}
    r = check("https://demo.example/", fetch=pages.__getitem__)
    assert r.status is Status.UNKNOWN
    assert not r.earns_points
    assert any("JS 수집 실패" in e and "missing.js" in e for e in r.evidence)


def test_one_of_several_js_failing_is_unknown():
    pages = {
        "https://demo.example/": '<script src="/a.js"></script><script src="/b.js"></script>',
        "https://demo.example/a.js": "console.log('clean');",
    }
    r = check("https://demo.example/", fetch=pages.__getitem__)
    assert r.status is Status.UNKNOWN
    assert len(r.evidence) == 1 and "b.js" in r.evidence[0]


def test_key_found_with_partial_js_failure_is_fail():
    pages = {
        "https://demo.example/": '<script src="/a.js"></script><script src="/b.js"></script>',
        "https://demo.example/a.js": f'const k="{fake_openai()}";',
    }
    r = check("https://demo.example/", fetch=pages.__getitem__)
    assert r.status is Status.FAIL
    assert any("OpenAI 키" in e for e in r.evidence)
    assert any("JS 수집 실패" in e for e in r.evidence)


def test_html_fetch_failure_is_unknown():
    r = check("https://down.example/", fetch={}.__getitem__)
    assert r.status is Status.UNKNOWN
    assert "HTML 수집 실패" in r.evidence[0]


def test_only_pass_earns_points():
    pages = {"https://demo.example/": "<html>clean</html>"}
    r = check("https://demo.example/", fetch=pages.__getitem__)
    assert r.status is Status.PASS and r.earns_points

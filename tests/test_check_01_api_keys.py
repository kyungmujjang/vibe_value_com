"""점검 항목 1 테스트. 인터넷 없이 돌고, 가짜 키는 실행 시점에 이어 붙여 만든다.

가짜 키를 소스에 통째로 쓰면 GitHub 비밀 키 차단(push protection)에 걸릴 수 있으므로
접두어와 몸통을 따로 두고 런타임에 합친다.
"""
from scanner.checks.check_01_api_keys import check, mask, scan_texts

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
    assert r.as_tuple() == (1, True, [])


def test_openai_key_in_inline_script_fails():
    key = fake_openai()
    html = f"<script>const apiKey = '{key}';</script>"
    item, passed, evidence = scan_texts([("index.html", html)]).as_tuple()
    assert item == 1 and passed is False
    assert len(evidence) == 1
    assert "OpenAI 키" in evidence[0]
    assert mask(key) in evidence[0]


def test_legacy_openai_key_detected():
    r = scan_texts([("app.js", f'fetch(u,{{headers:{{a:"{fake_openai_legacy()}"}}}})')])
    assert not r.passed and "OpenAI 키" in r.evidence[0]


def test_anthropic_key_not_double_counted_as_openai():
    js = f'const k="{fake_anthropic()}";'
    r = scan_texts([("main.js", js)])
    assert not r.passed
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
    assert scan_texts([("main.js", js)]).passed


def test_short_sk_string_is_not_flagged():
    assert scan_texts([("main.js", "var x='sk-short';")]).passed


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
    assert not r.passed
    assert any("assets/index-abc.js" in e and "OpenAI 키" in e for e in r.evidence)


def test_check_records_failed_js_fetch_and_continues():
    pages = {"https://demo.example/": "<script src='missing.js'></script>"}
    r = check("https://demo.example/", fetch=pages.__getitem__)
    assert r.passed  # 키는 못 찾음
    assert any("JS 수집 실패" in e for e in r.evidence)

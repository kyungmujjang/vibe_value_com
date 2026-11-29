"""브라우저 코드 점검(web/lib/check)이 읽는 규칙 파일이 파이썬 규칙과 같은지 (2026-11-29).
파이썬 정규식·목록을 고치면 `python3 -m scanner.export_js_rules`로 다시 만들 것. 판정 흐름 대조는 `python3 -m eval.parity_js`."""
import re

from scanner import export_js_rules as ex


def test_rules_file_is_fresh():
    assert ex.OUT.read_text(encoding="utf-8") == ex.render(), "rules.gen.json이 오래됨 → python3 -m scanner.export_js_rules"


def test_translation_keeps_unicode_word_rules():
    js = ex.py2js(r"(?<![\w.])\bfoo\d+(?P<n>x)(?P=n)\"", re.I)
    assert "\\p{L}\\p{N}_" in js["source"] and "\\p{Nd}" in js["source"]
    assert "(?<n>x)\\k<n>" in js["source"] and '\\"' not in js["source"]
    assert set(js["flags"]) == {"u", "i"}

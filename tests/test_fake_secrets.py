"""평가용 가짜 비밀값 채우기 (eval/fake_secrets.py): 자리표시가 모두 채워지고, 채운 값은 스캐너가 실제로 잡는 형식이어야 한다."""
from eval.fake_secrets import FAKES, fill_text
from scanner.checks import check_01_api_keys as c01
from scanner.checks import check_03_db_admin_keys as c03


def test_every_marker_is_replaced():
    text = " ".join(FAKES)
    out = fill_text(text)
    assert "__FAKE_" not in out


def test_filled_values_are_caught_by_scanners():
    for marker in ("__FAKE_OPENAI__", "__FAKE_GITHUB__", "__FAKE_DISCORD_WEBHOOK__", "__FAKE_TELEGRAM__"):
        assert c01.scan_texts([("a.py", f'X = "{fill_text(marker)}"')]).evidence, marker
    url = fill_text("postgresql://u:__FAKE_DB_PASSWORD__@db.abcdefghijklmnopqrst.supabase.co/postgres")
    assert c03.scan_texts([("a.py", url)]).evidence

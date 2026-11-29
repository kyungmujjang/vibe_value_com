"""2026-11-26 범위 확대: 1번 범용 서비스 키, 3번 DB 접속 주소 비밀번호, 4번 .env 파일, 5번 치명 승격.
가짜 토큰은 실행할 때 조각을 이어 붙여 만든다 (저장소에 이어진 토큰이 올라가면 GitHub 비밀 키 차단에 걸림)."""
import pytest

from scanner import quick
from scanner.checks import check_01_api_keys as c01
from scanner.checks import check_03_db_admin_keys as c03
from scanner.checks import check_04_secret_files as c04
from scanner.code_input import CodeFile, CodeInput, from_pasted
from scanner.result import CheckResult, Status
from scanner.scoring import SEVERITY

BODY = "Vb7Qk2Lm9Zt4Rw8Np3Hs6Jd1Fg5Cx0Ty"  # 반복 없는 가짜 몸통


def J(*parts):
    return "".join(parts)


FAKES = {
    "GitHub 토큰": J("gh", "p_", BODY, "a1B2"),
    "GitLab 토큰": J("gl", "pat-", BODY[:22]),
    "AWS 접근 키": J("AK", "IA", "QWERTYUIOPLKJHGF"),
    "Slack 토큰": J("xo", "xb-", "1234567890-", BODY[:20]),
    "Slack 웹훅": J("https://hooks.", "slack.com/services/", "T0ABCDEF1/", "B0ABCDEF2/", BODY[:24]),
    "Discord 웹훅": J("https://discord.com/api/", "webhooks/", "123456789012345678/", BODY, BODY[:20]),
    "Telegram 봇 토큰": J("123456789", ":AA", BODY, "z"),
    "Hugging Face 토큰": J("h", "f_", BODY, "Qw"),
}


@pytest.mark.parametrize("kind", list(FAKES))
def test_01_extra_service_keys_found_and_masked(kind):
    secret = FAKES[kind]
    r = c01.scan_texts([("bot.py", f'TOKEN = "{secret}"')])
    assert r.status is Status.FAIL and kind in r.evidence[0] and secret not in r.evidence[0]


@pytest.mark.parametrize("text", [
    J('TOKEN = "', "gh", "p_", "x" * 36, '"'),            # 자리표시 (같은 글자 반복)
    J('TOKEN = "', "gh", "p_", "your_token_here_", "a" * 20, '"'),
    "AIzaSyD-public-firebase-web-key-looks-like-this",   # Google 웹 키는 일부러 안 잡음
    "const discord = 'see https://discord.com/developers'",
])
def test_01_placeholders_and_public_keys_are_not_found(text):
    assert c01.scan_texts([("a.js", text)]).status is Status.PASS


@pytest.mark.parametrize("url, found", [
    (J("postgres", "ql://app:", "S3cr3tPw9", "@db.abcdefghij.supabase.co:5432/postgres"), True),
    (J("mongodb+srv", "://me:", "Tr0ub4dor", "@cluster0.ab1cd.mongodb.net/test"), True),
    ("postgres://user:password@db.example.supabase.co/postgres", False),   # 자리표시 비밀번호
    ("postgres://app:${DB_PASSWORD}@db.example.com/app", False),
    ("postgresql://postgres:secret123@localhost:5432/dev", False),           # 로컬 DB
    ("redis://default:abc123@redis:6379", False),                            # docker 서비스 이름
])
def test_03_db_url_with_password(url, found):
    r = c03.scan_texts([("settings.py", f'DATABASE_URL = "{url}"')])
    assert (r.status is Status.FAIL) is found
    if found:
        assert ":***@" in r.evidence[0] and url.split(":")[2].split("@")[0] not in r.evidence[0]


def repo(*files, complete=True):
    return CodeInput([CodeFile(p, t) for p, t in files], complete=complete)


@pytest.mark.parametrize("files, want", [
    ((("app/.env", "OPENAI_API_KEY=" + J("abc", "def123456")), ), Status.FAIL),
    (((".env.local", "export TOKEN='s3cretvalue'\nDEBUG=true"),), Status.FAIL),
    (((".streamlit/secrets.toml", 'api_key = "realvalue123"'),), Status.FAIL),
    (((".env.example", "OPENAI_API_KEY=your_key_here"),), Status.NOT_CHECKED),   # 설명용
    (((".env", "OPENAI_API_KEY=\nPORT=3000\nNAME=<your-name>"),), Status.NOT_CHECKED),  # 값 없음·자리표시뿐
    ((("main.py", "print(1)"),), Status.NOT_CHECKED),
])
def test_04_env_files(files, want):
    r = c04.check(repo(*files))
    assert r.status is want
    if want is Status.FAIL:
        assert "s3cret" not in r.evidence[0] and "realvalue" not in r.evidence[0] and "abcdef" not in r.evidence[0]


def test_04_shows_variable_names_only():
    r = c04.check(from_pasted([(".env", "OPENAI_API_KEY=" + J("sk", "-live", "abc123") + "\nSLACK_TOKEN=t0ken")]))
    assert "OPENAI_API_KEY" in r.evidence[0] and "abc123" not in r.evidence[0]


def test_05_is_critical_now_and_shows_as_alarm():
    assert SEVERITY[5] == "치명"
    items = (1, 2, 3, 5, 8, 11, 13, 19, 21)
    cost_bomb = [CheckResult(i, Status.FAIL if i == 5 else Status.PASS, []) for i in items]
    cosmetic = [CheckResult(i, Status.FAIL if i in (13, 21) else Status.PASS, []) for i in items]
    assert [a["id"] for a in quick.summarize(cost_bomb, "quick_code")["alarms"]] == [5]
    assert quick.summarize(cosmetic, "quick_code")["alarms"] == []  # 버전 고정·다른 PC 실행은 경보가 아님


def test_free_card_shows_env_file_as_alarm_without_location():
    res = quick.code_results(repo((".env", "OPENAI_API_KEY=" + J("abc", "realvalue9")), ("a.py", "print(1)")))
    card = quick.summarize(res, "quick_code")
    assert [a["id"] for a in card["alarms"]] == [4] and card["alarms"][0]["reissue"] and "realvalue9" not in str(card)

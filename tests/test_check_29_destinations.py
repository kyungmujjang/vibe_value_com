"""29번 내 데이터가 어디로 가나 (정보 항목, 점수 없음). 인터넷 없이 돈다."""
import pytest

from scanner import report
from scanner.checks import check_29_data_destinations as c29
from scanner.checks.check_27_request_flood import Observation
from scanner.code_input import from_pasted
from scanner.result import CheckResult, Status
from scanner.scoring import ALL_ITEMS, INFO_ITEMS, quality_score, share_security_score, solo_score

HOOK_TOKEN = "AbCdEf" + "123456" * 6


def run(files):
    return c29.check(from_pasted(files))


def test_sdk_literal_db_url_and_next_line_url():
    r = run([("a.py", "import openai\nimport requests\nr = requests.get(\n    f\"https://api.github.com/repos/{x}\")\n"
                      "DB = 'postgresql://u:pw@db.abc.supabase.co:5432/postgres'\n")])
    text = "\n".join(r.evidence)
    assert r.status is Status.INFO and r.evidence[0].startswith("바깥 3곳")
    assert "api.openai.com (AI)" in text and "api.github.com (개발 서비스)" in text and "db.abc.supabase.co (DB·저장소)" in text
    assert "pw" not in text  # DB 주소의 비밀번호는 안 보임


def test_only_host_never_full_url_webhook_token_hidden():
    r = run([("bot.js", f'await fetch("https://discord.com/api/webhooks/123/{HOOK_TOKEN}", {{method: "POST"}})')])
    assert "discord.com (메신저·알림)" in r.evidence[1]
    assert HOOK_TOKEN not in str(r.evidence) and "webhooks" not in str(r.evidence)


def test_env_destination_names_and_own_site_vars_skipped():
    r = run([("a.py", "requests.post(os.environ['SUMMARY_API_URL'], json=d)\n"),
             ("vite.config.js", "const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;")])
    assert r.evidence[0].startswith("바깥으로 보내는 곳을 찾지 못함")
    assert "SUMMARY_API_URL" in r.evidence[1] and "VERCEL" not in str(r.evidence)


@pytest.mark.parametrize("files", [
    [("a.py", "# 문서: https://docs.python.org/3/\nprint(1)\n")],               # 주석 링크
    [("a.js", 'const home = "https://github.com/me/repo";')],                # 네트워크 호출 아님 + 모르는 호스트
    [("a.py", "requests.get('http://localhost:8000/api')\n")],               # 내 컴퓨터
    [("a.py", "requests.get('https://api.example.com/x')\n")],               # 예약 도메인
])
def test_not_destinations(files):
    assert run(files).evidence[0].startswith("바깥으로 보내는 곳을 찾지 못함")


def test_supabase_firebase_sdk_without_literal_url():
    r = run([("main.js", 'import { createClient } from "@supabase/supabase-js";\nimport { initializeApp } from "firebase/app";')])
    text = str(r.evidence)
    assert "supabase.co" in text and "firestore.googleapis.com" in text


def test_no_code_files_not_checked():
    assert run([("README.md", "https://api.openai.com")]).status is Status.NOT_CHECKED


class FakeSession:
    def __init__(self, reqs):
        self.reqs = reqs

    def get(self, name):
        assert name == "requests"
        return Observation(200, self.reqs)


def test_url_mode_lists_other_sites_only():
    reqs = ["https://my-app.vercel.app/", "https://my-app.vercel.app/assets/a.js", "https://fonts.googleapis.com/css2?x",
            "https://www.googletagmanager.com/gtag/js?id=G-1", "https://other-app.vercel.app/api/x",
            "https://abc.supabase.co/rest/v1/memos?select=*"]
    r = c29.check_url("https://my-app.vercel.app/", session=FakeSession(reqs))
    text = str(r.evidence)
    assert r.evidence[0].startswith("바깥 4곳")  # 같은 vercel.app이라도 다른 앱은 바깥
    assert "my-app.vercel.app" not in text and "select" not in text  # 주소 뒤(쿼리)는 안 보임
    assert "www.googletagmanager.com (분석·광고)" in text and "abc.supabase.co (DB·저장소)" in text


def test_info_item_never_affects_scores():
    assert 29 not in ALL_ITEMS and INFO_ITEMS == (29,)
    base = [CheckResult(i, Status.PASS, []) for i in ALL_ITEMS]
    with29 = base + [CheckResult(29, Status.INFO, ["바깥 9곳"])]
    for f in (solo_score, share_security_score, quality_score):
        assert f(base).value == f(with29).value


def test_report_shows_info_item_without_guide():
    rep = report.build([CheckResult(29, Status.INFO, ["바깥 1곳 (…)", "api.openai.com (AI) — a.py"])], "code", guide=True)
    item = next(i for i in rep["items"] if i["id"] == 29)
    assert item["status"] == "정보" and item["severity"] == "정보"
    assert all(g["id"] != 29 for g in rep["guide"]["items"])

"""2026-12-07: 주소 성적표 카드 뒷면 — 첫 화면 HTML·같은 사이트 JS에서 데이터 보내는 곳(요청 추가 없음)."""
from scanner import quick
from scanner.checks import check_29_data_destinations as c29

SITE = "https://myapp.vercel.app/"

HTML = """<html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=X">
<link rel="icon" href="https://cdn.other-icons.com/i.png">
<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>
<script src="/assets/app.js"></script>
</head><body><a href="https://discord.com/invite/abc">커뮤니티</a></body></html>"""
JS = ('const s=createClient("https://abcd.supabase.co","k");fetch("https://api.mytracker.io/v1/e",{method:"POST"});'
      'const a={href:"https://slack.com/x"};const d="https://reactjs.org/docs/error";host:"firestore.googleapis.com";'
      'fetch("https://myapp.vercel.app/api/x")')


def test_hosts_in_page():
    hosts = c29.hosts_in_page(SITE, [(SITE, HTML), (SITE + "assets/app.js", JS)])
    assert set(hosts) == {"fonts.googleapis.com", "www.googletagmanager.com", "abcd.supabase.co", "api.mytracker.io",
                          "firestore.googleapis.com"}
    # 아이콘 링크·화면 속 <a> 링크·href 값·문서 링크·내 사이트는 안 셈
    assert "discord.com" not in hosts and "slack.com" not in hosts and "reactjs.org" not in hosts


def test_quick_url_has_sends():
    def fetch(u):
        if u == SITE:
            return HTML
        if u.endswith("app.js"):
            return JS
        raise OSError("없음")

    def request(u):
        raise OSError("없음")

    sends: list = []
    res, extra = quick._url_all(SITE, fetch=fetch, request=request, sends=sends)
    card = quick.summarize(res, "quick_url", extra=extra, url_sends=sends)
    kinds = {s["host"]: s["kind"] for s in card["sends"]}
    assert kinds["abcd.supabase.co"] == "DB·저장소" and kinds["www.googletagmanager.com"] == "분석·광고"
    assert card["sends_more"] == 0
    # 보내는 곳은 판정이 아님: 앞면 "키·DB 노출 없음" 판단과 무관
    assert "sends" not in quick.summarize(res, "quick_url", extra=extra)

"""점검 항목 25 테스트. 브라우저 테스트는 이 컴퓨터 안의 시험 서버만 쓰고, 버튼은 누르지 않는다."""
import pytest

from scanner.checks import check_25_unfinished as c
from scanner.result import Status
from tests.test_collect import _serve, needs_browser


# --- 화면 글자 ---

@pytest.mark.parametrize("text", [
    "Lorem ipsum dolor sit amet", "AI 일정 만들기 (Coming soon)", "프리미엄 결제 (TODO: 결제 연동)",
    "결제 기능 준비 중입니다", "준비중", "AI 요약 (데모)", "Export [demo]",
])
def test_unfinished_text_is_found(text):
    assert c.find_text_marks(text)


@pytest.mark.parametrize("text", [
    "이번 주 독서 To-Do",  # 6호 함정
    "곧 시작하는 북클럽",  # 6호 함정
    "셀러 준비물 체크리스트 (장터 전날 To-Do)",  # 10호 함정
    "TODO 리스트 앱", "todo", "PHOTODOC", "데모데이 신청",
])
def test_feature_names_are_not_flagged(text):
    assert c.find_text_marks(text) == []


# --- 처리 함수 판정 ---

@pytest.mark.parametrize("code", ["() => {}", "()=>{}", "e=>{}", "async () => { }", "function(){}", "function onClick(e) {}", "()=>void 0"])
def test_empty_handlers(code):
    assert c.judge_handlers([code]) == "눌러도 아무 일이 없음 (처리 함수가 비어 있음)"


def test_no_handler_and_alert_only():
    assert c.judge_handlers([]) == "눌러도 아무 일이 없음 (처리 함수 없음)"
    assert c.judge_handlers(['()=>alert("결제 기능은 준비 중이에요")']) == "'준비 중' 알림만 띄움"
    assert c.judge_handlers(['()=>{alert("저장했어요")}']) is None  # 실제 동작 뒤 알림일 수 있음
    assert c.judge_handlers(["(){ alert('곧 열려요'); }"]) == "'준비 중' 알림만 띄움"  # function 뒤부터 잘린 꼴
    assert c.judge_handlers(["() => setCount(c => c + 1)"]) is None
    assert c.judge_handlers(["()=>{}", "e=>save(e)"]) is None


def test_cut_function_from_minified_line():
    assert c.cut_function('()=>{a("}");b()},x=1') == '()=>{a("}");b()}'
    assert c.cut_function("e=>f(e),next=2") == "e=>f(e)"
    assert c.cut_function("function(){},y") == "function(){}"


def test_judge_skips_native_and_delegated_buttons():
    s = c.PageScan(200, "정상 화면", [
        c.ButtonInfo("링크 안 버튼", [], native=True),
        c.ButtonInfo("jQuery 위임", [], delegated=True),
        c.ButtonInfo("저장", ["()=>save()"]),
    ])
    assert c.judge(s).status is Status.PASS
    s.buttons.append(c.ButtonInfo("결제", ["()=>{}"]))
    r = c.judge(s)
    assert r.status is Status.FAIL and "결제" in r.evidence[0]


def test_page_not_opening_or_browser_failure_is_unknown():
    assert c.judge(c.PageScan(404)).status is Status.UNKNOWN

    def broken(url):
        raise RuntimeError
    assert c.check("https://demo.example/", scan=broken).status is Status.UNKNOWN


# --- 실제 브라우저 ---

PAGE = """<!doctype html><html lang="ko"><head><meta charset="utf-8"></head><body>
<p>이번 주 독서 To-Do · 곧 시작하는 북클럽</p>
<button id="empty">빈 처리</button>
<button id="none">처리 없음</button>
<button id="alert">알림만</button>
<button id="real">저장</button>
<button disabled>비활성</button>
<form action="/send"><button>보내기</button></form>
<form id="f"><button>제출</button></form>
<script>
document.getElementById('empty').addEventListener('click', () => {});
document.getElementById('alert').onclick = function(){ alert('곧 열려요'); };
document.getElementById('real').addEventListener('click', () => { localStorage.setItem('x', '1'); });
document.getElementById('f').addEventListener('submit', e => { e.preventDefault(); console.log('ok'); });
</script></body></html>"""

DELEGATED = """<!doctype html><html><head><meta charset="utf-8"></head><body>
<button class="act">위임 버튼</button>
<script>document.addEventListener('click', e => { if (e.target.matches('.act')) console.log(1); });</script></body></html>"""


@pytest.fixture
def site(tmp_path):
    (tmp_path / "p.html").write_text(PAGE, encoding="utf-8")
    (tmp_path / "d.html").write_text(DELEGATED, encoding="utf-8")
    srv, base = _serve(tmp_path)
    yield base
    srv.shutdown()


@needs_browser
def test_real_browser_finds_empty_none_alert_only(site):
    r = c.check(site + "p.html")
    assert r.status is Status.FAIL
    flagged = " ".join(r.evidence)
    assert "'빈 처리'" in flagged and "'처리 없음'" in flagged and "'알림만'" in flagged
    for ok in ("'저장'", "'비활성'", "'보내기'", "'제출'", "To-Do", "북클럽"):
        assert ok not in flagged


@needs_browser
def test_real_browser_document_delegation_is_not_flagged(site):
    assert c.check(site + "d.html").status is Status.PASS

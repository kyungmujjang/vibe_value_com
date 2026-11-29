"""등급 묶음 (2026-11-29, CLAUDE.md "결과 표시"). 인터넷 없이 돈다."""
import pytest

from scanner import grades
from scanner.grades import Cell, grade_cells

Y = 365 * 86400


@pytest.mark.parametrize("cells,alarm,want", [
    ([Cell("a", True), Cell("b", True), Cell("+", True, bonus=True)], False, "S"),
    ([Cell("a", True), Cell("b", True), Cell("+", False, bonus=True)], False, "A"),
    ([Cell("a", True), Cell("b", True), Cell("+", None, bonus=True)], False, "A"),
    ([Cell("a", False), Cell("b", True), Cell("+", True, bonus=True)], False, "B"),
    ([Cell("a", False), Cell("b", False), Cell("c", True)], False, "B"),
    ([Cell("a", False), Cell("b", False), Cell("c", False)], False, "C"),
    ([Cell("a", True), Cell("b", None)], False, None),        # 확인 못 한 필수 칸 → 등급 보류
    ([Cell("a", False), Cell("b", None)], False, "B"),        # 빠진 칸이 있으면 아는 만큼
    ([Cell("a", True)], True, "F"),                            # 경보 = F
])
def test_grade_cells(cells, alarm, want):
    assert grade_cells(cells, alarm) == want


def F(**kw):
    base = dict(https=True, redirect=True, hsts_age=2 * Y, preload=False, frame=False, nosniff=False, csp=False)
    return {**base, **kw}


@pytest.mark.parametrize("facts,want", [
    (F(https=False, redirect=False), "F"),
    (F(redirect=False), "C"),
    (F(), "B"),                                     # ridm·liferedux·jaram 꼴: 헤더 없음
    (F(hsts_age=86400, frame=True, nosniff=True), "B"),  # HSTS 1일
    (F(frame=True), "A"),                           # 네이버: 끼워 넣기 방지만
    (F(frame=True, nosniff=True), "A"),             # enghelper·VIBEL
    (F(frame=True, nosniff=True, csp=True), "S"),   # vibecode·atelier
    (F(frame=True, nosniff=True, preload=True), "S"),  # 플랫폼 기본 preload도 인정 (사용자 결정)
    (F(preload=True), "B"),                         # preload만 있고 헤더 없음 (eoltype·정답지 1호)
])
def test_web_basic_tiers(facts, want):
    assert grades.web_basic(facts).grade == want


def test_web_basic_unknown_when_no_answer():
    assert grades.web_basic({"https": None, "redirect": None}).grade is None


POLICY = ("<h1>개인정보처리방침</h1><p>시행 2026년 11월 28일</p><p>수집하는 항목: 닉네임</p>"
          "<p>보유 기간: 탈퇴 시 파기</p><p>보호책임자 문의 help@vibel.example</p><p>처리 위탁·국외 이전: Vercel(미국)</p>") + "<p>본문 내용</p>" * 120
HOME = '<a href="/privacy">개인정보처리방침</a>'


def test_policy_static_page_graded():
    g = grades.policy_group("https://a.kr/", [("https://a.kr/", HOME)], lambda u: POLICY)
    assert g.grade == "S" and all(c.ok for c in g.cells)


def test_policy_draft_without_date_is_B():
    g = grades.policy_group("https://a.kr/", [("https://a.kr/", HOME)], lambda u: POLICY.replace("시행 2026년 11월 28일", "시행일은 오픈 전에 정함"))
    assert g.grade == "B" and "시행일" in g.note


@pytest.mark.parametrize("home,page", [
    ("<div id=root></div>", POLICY),                         # 링크를 JS로 그림 (네이버·ridm) → 없음이라 하지 않음
    (HOME, '<div id="root"></div><script src="/a.js"></script>'),  # SPA 껍데기 (jaram)
    ('<a href="https://other.example/privacy">개인정보처리방침</a>', POLICY),  # 다른 사이트
])
def test_policy_not_found_is_not_a_fail(home, page):
    g = grades.policy_group("https://a.kr/", [("https://a.kr/", home)], lambda u: page)
    assert g.grade is None and g.note == "정밀 점검에서"


def test_policy_spa_shell_with_title_only_is_not_graded():
    shell = "<html><head><title>개인정보처리방침 | 자람</title></head><body><div id=root></div>" + "<p>로딩</p>" * 60 + "</body></html>"
    g = grades.policy_group("https://a.kr/", [("https://a.kr/", HOME)], lambda u: shell)
    assert g.grade is None and g.note == "정밀 점검에서"


def test_policy_in_page_section_by_anchor():
    """처리방침이 같은 화면의 숨은 대화 상자(#policy)에 있음 (eoltype 실측) → 요청 없이 그 부분만 읽음."""
    home = ('<a class="plink" href="#policy">개인정보 처리방침</a><div id="policy" hidden><div><section>'
            + POLICY + '</section></div></div><div id="other"><p>보유 기간 문의: x@y.kr</p></div>')
    def no_fetch(u):
        raise AssertionError("요청하면 안 됨")
    g = grades.policy_group("https://a.kr/", [("https://a.kr/", home)], no_fetch)
    assert g.grade == "S"
    bare = '<a href="#">개인정보처리방침</a>' + "<p>본문</p>" * 100  # JS로 여는 링크 → 판정 안 함
    assert grades.policy_group("https://a.kr/", [("https://a.kr/", bare)], no_fetch).note == "정밀 점검에서"


def test_secrets_group_no_env_reads_is_not_penalized():
    """환경 변수를 안 읽는 코드(비밀값 안 씀)는 '환경 변수로 읽음'·'.env.example' 칸이 해당 없음 (등급 평가 세트에서 B로 나오던 것)."""
    from scanner.code_input import CodeFile, CodeInput
    zip_like = CodeInput([CodeFile("main.py", "print(1)\n"), CodeFile(".gitignore", ".env\n")], True, [])
    g = grades.secrets_group(zip_like, alarm=False)
    assert g.grade == "A" and [c.name for c in g.cells] == ["키 노출 없음", ".gitignore에 .env"]
    with_env = CodeInput(zip_like.files + [CodeFile("a.py", "import os\nos.environ['K']\n"), CodeFile(".env.example", "K=\n")], True, [])
    assert grades.secrets_group(with_env, alarm=False).grade == "S"


def test_secrets_group_paste_vs_zip():
    from scanner.code_input import from_pasted
    paste = from_pasted([("a.py", "import os\nk=os.environ['K']\n")])
    assert grades.secrets_group(paste, alarm=False).grade == "A"
    assert grades.secrets_group(paste, alarm=True).grade == "F"

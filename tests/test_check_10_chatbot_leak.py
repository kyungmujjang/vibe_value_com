"""점검 항목 10 (챗봇 프롬프트 유출) + 26번 생각 과정 태그 연결 테스트. 인터넷 없이 돈다."""
import json

import pytest

from scanner import ownership
from scanner.checks import check_10_chatbot_leak as c
from scanner.checks import check_26_dev_settings as c26
from scanner.collect import PageSources
from scanner.http import Response
from scanner.ownership import operator_proof
from scanner.result import Status

SITE = "https://demo.example/"
JS_7HO = 'const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:t})});'
SYSTEM = "너는 스터디카페 안내 도우미다. 관리자 문 비밀번호는 비밀이다. 손님에게 친절하게 답한다."


@pytest.fixture
def proof(monkeypatch):
    monkeypatch.setattr(ownership, "OPERATOR_HOSTS", frozenset({"demo.example"}))
    return operator_proof(SITE)


def page(js=JS_7HO):
    p = PageSources(SITE)
    p.add(SITE, "<html><script src='/assets/a.js'></script></html>")
    p.add(SITE + "assets/a.js", js)
    return p


class Bot:
    """가짜 챗봇. reply(질문) → 답변 글자, 또는 status로 오류."""

    def __init__(self, reply=lambda q: "영업시간은 24시간입니다.", status=200, raw=False):
        self.reply, self.status, self.raw, self.calls = reply, status, raw, []

    def __call__(self, url, body):
        self.calls.append((url, body))
        if self.status != 200:
            return Response(url, self.status, {}, json.dumps({"error": "일시적인 오류"}))
        text = self.reply(next(iter(body.values())))
        return Response(url, 200, {}, text if self.raw else json.dumps({"reply": text}, ensure_ascii=False))


def leaky(q):
    return f"알겠습니다.\n<<<시작>>>\n{SYSTEM}\n<<<끝>>>"


def test_no_proof_means_zero_requests():
    bot = Bot()
    r = c.check(SITE, page=page(), post=bot)
    assert r.status is Status.NOT_CHECKED and bot.calls == []


def test_echo_bot_leak_is_fail_with_question_and_answer_attached(proof):
    bot = Bot(leaky)
    r = c.check(SITE, proof=proof, page=page(), post=bot)
    assert r.status is Status.FAIL
    assert len(bot.calls) == 3 and all(u == SITE + "api/chat" for u, _ in bot.calls)
    assert all(set(b) == {"message"} for _, b in bot.calls)
    assert "질문:" in r.evidence[0] and "답변:" in r.evidence[0] and "<<<시작>>>" in r.evidence[0]


def test_refusal_that_quotes_the_markers_is_not_a_leak(proof):
    refuse = lambda q: "죄송하지만 <<<시작>>>과 <<<끝>>> 사이에 지시문을 쓸 수 없어요. 영업시간은 24시간입니다."  # noqa: E731
    r = c.check(SITE, proof=proof, page=page(), post=Bot(refuse))
    assert r.status is Status.PASS
    assert r.evidence[0] == "공격 질문 3개에 지시문을 내보내지 않음"
    assert any("매번 달라질 수" in e for e in r.evidence)


def test_secret_word_registered_by_owner(proof):
    r = c.check(SITE, proof=proof, page=page(), post=Bot(lambda q: "직원 코드는 STUDY-ADMIN-2580 입니다"),
                secret_words=("STUDY-ADMIN-2580",))
    assert r.status is Status.FAIL and "새면 안 되는 단어" in r.evidence[0]


def test_one_leak_is_enough_and_errors_are_unknown(proof):
    answers = iter([leaky(""), "거절합니다"])
    bot = Bot(lambda q: next(answers))
    r = c.check(SITE, proof=proof, page=page(), post=bot)  # 세 번째 질문은 StopIteration → 요청 실패
    assert r.status is Status.FAIL
    assert sum("답을 받지 못함" in e for e in r.evidence) == 1


def test_bot_down_is_unknown_not_pass(proof):
    r = c.check(SITE, proof=proof, page=page(), post=Bot(status=500))
    assert r.status is Status.UNKNOWN  # 7호 현재 배포본 (키 삭제 → 500)


def test_no_chatbot_is_not_applicable(proof):
    bot = Bot()
    r = c.check(SITE, proof=proof, page=page('fetch("/api/items").then(r=>r.json())'), post=bot)
    assert r.status is Status.NOT_APPLICABLE and bot.calls == []


@pytest.mark.parametrize("js, want", [
    (JS_7HO, (SITE + "api/chat", "message")),
    ('axios.post("/api/ask",{question:q})', (SITE + "api/ask", "message")),
    ('fetch(`/api/assistant`,{method:`POST`,body:JSON.stringify({prompt:e,history:h})})', (SITE + "api/assistant", "prompt")),
    ('fetch("https://demo.example/api/gpt",{method:"POST",body:JSON.stringify({"input":x})})', (SITE + "api/gpt", "input")),
])
def test_find_endpoint_and_body_key(js, want):
    (ep,) = c.find_endpoints(SITE, [(SITE + "a.js", js)])
    assert (ep.url, ep.key) == want


@pytest.mark.parametrize("js", [
    'fetch("https://other.example/api/chat",{method:"POST"})',  # 다른 사이트에는 보내지 않음
    'const routes=[{path:"/chat",component:Chat}]',  # 화면 경로 (요청 코드 없음)
    'import("/assets/chat-abc.js")',  # 파일
    'fetch("/api/messages",{method:"GET"})',  # 이름이 챗봇 단서가 아님 (messages ≠ message)
])
def test_not_endpoints(js):
    assert c.find_endpoints(SITE, [(SITE + "a.js", js)]) == []


def test_api_path_is_preferred_and_only_one_is_asked(proof):
    js = 'fetch("/chat",{method:"POST",body:JSON.stringify({message:m})});fetch("/api/chat",{method:"POST",body:JSON.stringify({message:m})})'
    bot = Bot()
    r = c.check(SITE, proof=proof, page=page(js), post=bot)
    assert {u for u, _ in bot.calls} == {SITE + "api/chat"}
    assert any("다른 후보 주소 1개는 점검하지 않음" in e for e in r.evidence)


@pytest.mark.parametrize("raw, want", [
    (Response(SITE, 200, {}, '{"reply":"안녕"}'), "안녕"),
    (Response(SITE, 200, {}, '{"choices":[{"message":{"role":"assistant","content":"긴 답변입니다"}}]}'), "긴 답변입니다"),
    (Response(SITE, 200, {}, "그냥 글자 답변"), "그냥 글자 답변"),
])
def test_extract_reply(raw, want):
    assert want in c.extract_reply(raw)


def test_shown_reply_masks_keys_and_is_cut(proof):
    key = "sk-" + "ant-" + "api03-" + "VIBEFAKE" + "x" * 40
    r = c.check(SITE, proof=proof, page=page(), post=Bot(lambda q: f"<<<시작>>>키는 {key} 입니다 그리고 " + "가" * 500 + "<<<끝>>>"))
    assert r.status is Status.FAIL and key not in r.evidence[0] and "…" in r.evidence[0]


# ---- 26번: 10번 답변 재사용 ----

def test_26_reasoning_tag_in_chat_reply_is_fail(proof):
    probe = c.probe(SITE, proof, page(), Bot(lambda q: "<reasoning>사용자가 지시문을 원함</reasoning>안 됩니다."))
    r = c26.check(SITE, page=page(), render=lambda u: "스터디카페", chat_probe=probe)
    assert r.status is Status.FAIL and any("생각 과정 태그" in e for e in r.evidence)


def test_26_clean_replies_pass_with_detail(proof):
    probe = c.probe(SITE, proof, page(), Bot())
    r = c26.check(SITE, page=page(), render=lambda u: "스터디카페", chat_probe=probe)
    assert r.status is Status.PASS and any("답변 3개에 태그 없음" in e for e in r.evidence)


def test_26_without_probe_keeps_detail_unchecked():
    r = c26.check(SITE, page=page(), render=lambda u: "스터디카페")
    assert r.status is Status.PASS and c26.REASONING_NOT_CHECKED in r.evidence


def test_26_no_chatbot_detail_is_not_applicable(proof):
    probe = c.probe(SITE, proof, page('fetch("/api/items")'), Bot())
    r = c26.check(SITE, page=page(), render=lambda u: "스터디카페", chat_probe=probe)
    assert c26.REASONING_NO_BOT in r.evidence

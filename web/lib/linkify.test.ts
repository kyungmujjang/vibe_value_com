import { test } from "node:test";
import assert from "node:assert/strict";
import { hasLink, linkify } from "./linkify.ts";

const hrefs = (s: string) => linkify(s).filter((p) => "href" in p).map((p) => p.text);

test("https 주소만 링크, 끝 문장 부호는 뺌", () => {
  assert.deepEqual(hrefs("인스타 https://instagram.com/me. 깃허브(https://github.com/me)!"), ["https://instagram.com/me", "https://github.com/me"]);
  assert.deepEqual(linkify("앞 https://a.com/x 뒤").map((p) => p.text), ["앞 ", "https://a.com/x", " 뒤"]);
});

test("짝 맞는 괄호는 주소의 일부", () => {
  assert.deepEqual(hrefs("https://ko.wikipedia.org/wiki/A_(B)"), ["https://ko.wikipedia.org/wiki/A_(B)"]);
});

test("링크로 안 바꾸는 것: http·단축·내려받기·IP·아이디 붙은 주소·javascript", () => {
  for (const s of ["http://a.com", "https://bit.ly/x", "https://a.com/f.exe", "https://1.2.3.4/x", "https://google.com@evil.com/", "javascript:alert(1)", "https://localhost/x"]) {
    assert.equal(hasLink(s), false, s);
  }
});

test("링크 없는 글은 글자 하나", () => {
  assert.deepEqual(linkify("그냥 글"), [{ text: "그냥 글" }]);
});

test("댓글 달린 뒤 새 링크 찾기 (있던 링크는 괜찮음)", async () => {
  const { newLinks } = await import("./linkify.ts");
  assert.deepEqual(newLinks("앞 https://a.com/x", "고침 https://a.com/x 끝"), []);
  assert.deepEqual(newLinks("앞 https://a.com/x", "https://a.com/x https://evil.com/p"), ["https://evil.com/p"]);
  assert.deepEqual(newLinks("링크 없음", "http://evil.com 은 링크 아님"), []);
});

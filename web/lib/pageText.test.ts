import assert from "node:assert/strict";
import { test } from "node:test";
import { pageText } from "./pageText.ts";

test("제목과 보이는 글자만, 스크립트·스타일·주석 뺌", () => {
  const t = pageText("<html><head><title> 내 앱 </title><style>.a{}</style><script>var k='x'</script></head><body><!-- 숨김 --><h1>로그인</h1><p>비밀번호&nbsp;입력</p></body></html>");
  assert.equal(t, "제목: 내 앱\n내 앱 로그인 비밀번호 입력");
});

test("3,000자에서 자름", () => {
  assert.equal(pageText("<p>" + "가".repeat(5000) + "</p>").length, 3000);
});

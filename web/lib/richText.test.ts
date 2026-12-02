import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeText, parse, plainText } from "./richText.ts";

test("옛 글은 글자 하나 그대로", () => {
  assert.deepEqual(parse("안녕\n둘째 줄"), [{ t: "text", v: "안녕\n둘째 줄" }]);
});

test("꾸밈 표시", () => {
  assert.deepEqual(parse("a[b]굵[i]기[/i][/b]z"), [
    { t: "text", v: "a" },
    { t: "mark", m: "b", kids: [{ t: "text", v: "굵" }, { t: "mark", m: "i", kids: [{ t: "text", v: "기" }] }] },
    { t: "text", v: "z" },
  ]);
  assert.deepEqual(parse("[c=r]빨[/c][big]큰"), [
    { t: "mark", m: "c-r", kids: [{ t: "text", v: "빨" }] },
    { t: "mark", m: "big", kids: [{ t: "text", v: "큰" }] }, // 안 닫혀도 끝에서 닫음
  ]);
});

test("짝 없는 닫기·모르는 표시·다른 색은 글자", () => {
  assert.deepEqual(parse("x[/b]y[c=red]z[script]"), [{ t: "text", v: "x[/b]y[c=red]z[script]" }]);
});

test("이스케이프: 친 글자 그대로 보임", () => {
  for (const s of ["[b]진짜 글자[/b]", "\\[b]", "[사진 1] 글자", "a\\b[c]", "[[]", "[[][b]"]) {
    assert.equal(plainText(escapeText(s)), s, s);
  }
});

test("코드 블록 안은 꾸밈 안 읽음, 앞뒤 줄바꿈 흡수", () => {
  assert.deepEqual(parse("위\n```\nx = '[b]'\nprint(x)\n```\n아래"), [
    { t: "text", v: "위" },
    { t: "code", v: "x = '[b]'\nprint(x)" },
    { t: "text", v: "아래" },
  ]);
  assert.deepEqual(parse("```\n안 닫힘"), [{ t: "text", v: "```\n안 닫힘" }]);
});

test("사진은 꾸밈 밖으로, 앞뒤 꾸밈은 이어짐", () => {
  assert.deepEqual(parse("[b]앞\n[사진 1]\n뒤[/b]"), [
    { t: "mark", m: "b", kids: [{ t: "text", v: "앞" }] },
    { t: "img", n: 1 },
    { t: "mark", m: "b", kids: [{ t: "text", v: "뒤" }] },
  ]);
});

test("깊이 제한", () => {
  const deep = "[b]".repeat(20) + "x";
  const s = JSON.stringify(parse(deep));
  assert.ok((s.match(/"m":"b"/g) || []).length <= 8);
});

test("plainText", () => {
  assert.equal(plainText("[b]굵[/b] 글 [사진 1] ```"), "굵 글  ```");
});

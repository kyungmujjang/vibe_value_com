import { test } from "node:test";
import assert from "node:assert/strict";

import { hasToken, sameSite } from "./ownershipShape.ts";

test("인증 meta 태그 찾기", () => {
  const t = "vibel-0123456789abcdef01234567";
  assert.ok(hasToken(`<head><meta name="vibel-verify" content="${t}"></head>`, t));
  assert.ok(hasToken(`<meta content='${t}' name='vibel-verify' />`, t));
  assert.ok(!hasToken(`<meta name="description" content="${t}">`, t)); // 다른 meta에 적힌 글자는 아님
  assert.ok(!hasToken(`<meta name="vibel-verify" content="vibel-other">`, t));
  assert.ok(!hasToken(`<!-- ${t} --> <p>${t}</p>`, t));
});

test("같은 사이트", () => {
  assert.ok(sameSite("www.a.kr", "a.kr") && sameSite("a.kr", "a.kr") && !sameSite("b.a.kr", "a.kr") && !sameSite("evil.kr", "a.kr"));
});

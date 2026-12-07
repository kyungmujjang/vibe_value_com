import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRepoUrl, starsText, toRepoInfo } from "./repo.ts";

test("GitHub 저장소 주소만 owner/repo로 (2026-12-07)", () => {
  assert.equal(parseRepoUrl("https://github.com/ibelick/skills"), "ibelick/skills");
  assert.equal(parseRepoUrl("github.com/a-b/c.d/tree/main/x"), "a-b/c.d");
  assert.equal(parseRepoUrl("https://github.com/a/b.git"), "a/b");
  assert.equal(parseRepoUrl(""), null);
  assert.equal(parseRepoUrl("https://gitlab.com/a/b"), false);
  assert.equal(parseRepoUrl("https://github.com/a"), false);
  assert.equal(parseRepoUrl("https://github.com.evil.com/a/b"), false);
  assert.equal(parseRepoUrl("https://github.com/a/.."), false);
});

test("별 수 줄여 쓰기", () => {
  assert.deepEqual([999, 3100, 14000, 58000, 1_250_000].map(starsText), ["999", "3.1k", "14k", "58k", "1.3m"]);
});

test("API 응답 → 저장 값 (비공개·이상한 값 거절, 설명 한 줄)", () => {
  assert.deepEqual(toRepoInfo({ full_name: "a/b", description: "줄\n바꿈", stargazers_count: 12, license: { spdx_id: "MIT" } }),
    { full_name: "a/b", description: "줄 바꿈", stars: 12, license: "MIT" });
  assert.equal(toRepoInfo({ full_name: "a/b", private: true }), null);
  assert.equal(toRepoInfo({ full_name: "../x" }), null);
  assert.equal(toRepoInfo({ full_name: "a/b", license: { spdx_id: "NOASSERTION" } })?.license, null);
});

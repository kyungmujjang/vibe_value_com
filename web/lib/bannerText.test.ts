import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerOrder, isBannerKey } from "./bannerText.ts";

test("배너 1번 순서: 고른 것이 맨 앞, 모르는 값은 기본", () => {
  assert.deepEqual(bannerOrder("A"), ["A", "B"]);
  assert.deepEqual(bannerOrder("B"), ["B", "A"]);
  assert.deepEqual(bannerOrder("Z"), ["A", "B"]);
  assert.deepEqual(bannerOrder(undefined), ["A", "B"]);
  assert.equal(isBannerKey("B"), true);
  assert.equal(isBannerKey("a"), false);
});

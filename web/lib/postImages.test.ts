import assert from "node:assert/strict";
import { test } from "node:test";
import { compact, splitBody, usedNumbers } from "./postImages.ts";

test("쓴 사진만 나온 순서대로 1..k로, 없는 번호는 지움", () => {
  const r = compact("가\n[사진 3]\n나\n[사진 1]\n[사진 9]\n[사진 3]", [1, 3]);
  assert.equal(r.body, "가\n[사진 1]\n나\n[사진 2]\n\n[사진 1]");
  assert.deepEqual(r.order, [3, 1]);
  assert.deepEqual(usedNumbers("[사진1] [사진 2]"), [1, 2]);
});

test("글 화면 조각: 범위 밖 번호는 글자로 남김", () => {
  assert.deepEqual(splitBody("앞[사진 1]뒤[사진 5]", 1), [{ text: "앞" }, { image: 0 }, { text: "뒤[사진 5]" }]);
});

test("사진 앞뒤 줄바꿈 한 개는 지움", () => {
  assert.deepEqual(splitBody("가\n[사진 1]\n나", 1), [{ text: "가" }, { image: 0 }, { text: "나" }]);
  assert.deepEqual(splitBody("[사진 1]\n[사진 2]", 2), [{ image: 0 }, { image: 1 }]);
});

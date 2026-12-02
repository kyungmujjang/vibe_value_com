import { test } from "node:test";
import assert from "node:assert/strict";
import { showError } from "./formError.ts";

test("글로 보이는 오류는 입력·크기·횟수 한도만", () => {
  assert.equal(showError(400, "댓글이 달린 글엔 새 링크를 넣을 수 없음"), "댓글이 달린 글엔 새 링크를 넣을 수 없음");
  assert.equal(showError(413, "너무 김"), "너무 김");
  assert.equal(showError(429, "하루 30개까지"), "하루 30개까지");
  assert.equal(showError(429, "잠시 뒤 다시"), "");
  assert.equal(showError(400, "잘못된 요청"), "");
  assert.equal(showError(503, "저장 실패"), "");
  assert.equal(showError(403, "수정할 수 없는 글"), "");
  assert.equal(showError(undefined, "x"), "");
  assert.equal(showError(400, undefined), "");
});

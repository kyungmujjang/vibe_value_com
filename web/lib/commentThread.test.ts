import { test } from "node:test";
import assert from "node:assert/strict";
import { thread } from "./commentThread.ts";

test("답글은 원래 댓글 아래, 지워진 원래 댓글은 자리만", () => {
  const rows = [{ id: 1 }, { id: 2 }, { id: 3, parent_id: 1 }, { id: 5, parent_id: 4 }, { id: 6 }, { id: 7, parent_id: 1 }];
  assert.deepEqual(thread(rows).map((x) => ("ghost" in x ? `g${x.ghost}` : `${x.reply ? "r" : "c"}${x.c.id}`)), ["c1", "r3", "r7", "c2", "g4", "r5", "c6"]);
});

test("답글 없는 옛 댓글은 그대로", () => {
  assert.deepEqual(thread([{ id: 2 }, { id: 1 }]).map((x) => ("c" in x ? x.c.id : 0)), [1, 2]);
});

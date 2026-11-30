import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { safeGet } from "./safeFetch.ts";

test("내부망 주소는 연결 단계에서 거절 (DNS 재바인딩 포함)", async () => {
  const srv = http.createServer((_q, r) => r.end("hi")).listen(0);
  const port = (srv.address() as { port: number }).port;
  await assert.rejects(safeGet(`https://localhost:${port}/`), /내부망/);
  await assert.rejects(safeGet(`http://localhost:${port}/`), /https/);
  // 시험용으로만 허용하면 본문 상한까지 받음
  const r = await safeGet(`http://localhost:${port}/`, { allowPrivate: true, maxBytes: 1 });
  assert.equal(r.status, 200);
  assert.equal(r.body, "h");
  srv.close();
  srv.closeAllConnections();
});

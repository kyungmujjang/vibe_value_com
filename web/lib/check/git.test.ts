import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { GitReadError, inflateAt, wanted } from "./git.ts";

// 직접 만든 zlib 풀기를 노드 zlib과 대조 (고정·동적·저장 블록, 뒤에 붙은 다음 객체)
test("inflateAt = 노드 zlib, 끝 위치까지", () => {
  const rnd = (n: number, seed: number) => { const b = new Uint8Array(n); let x = seed; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; } return b; };
  const samples = [new Uint8Array(0), new TextEncoder().encode("hello hello hello"), new TextEncoder().encode("가나다 ".repeat(5000)), rnd(70_000, 7)];
  for (const s of samples) for (const level of [0, 1, 9]) {
    const z = zlib.deflateSync(s, { level });
    const buf = new Uint8Array([...z, 1, 2, 3]);
    const budget = { inflated: 0, objects: 0, add(n: number) { this.inflated += n; } };
    const [out, end] = inflateAt(buf, 0, s.length, budget as never);
    assert.deepEqual(out, s);
    assert.equal(end, z.length);
  }
});

test("깨진 흐름·크기 초과는 GitReadError", () => {
  const z = zlib.deflateSync(new TextEncoder().encode("abcdefgh".repeat(100)));
  const budget = { inflated: 0, objects: 0, add() {} };
  assert.throws(() => inflateAt(z.subarray(0, z.length - 6), 0, 1e6, budget as never), GitReadError);
  assert.throws(() => inflateAt(z, 0, 10, budget as never), GitReadError);
  const bad = new Uint8Array(z); bad[bad.length - 1] ^= 1; // adler32 틀림
  assert.throws(() => inflateAt(bad, 0, 1e6, budget as never), GitReadError);
});

test("설정·훅은 안 읽음", () => {
  assert.ok(wanted("HEAD") && wanted("refs/heads/main") && wanted("objects/pack/p.pack") && wanted("objects/ab/" + "c".repeat(38)));
  assert.ok(!wanted("config") && !wanted("hooks/pre-commit") && !wanted("index") && !wanted("objects/pack/p.idx"));
});

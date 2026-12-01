import { test } from "node:test";
import assert from "node:assert/strict";
import { notebookToCode, quickCode, splitlines } from "./quick.ts";

// 가짜 키는 실행 중에 조각을 이어 만듦 (저장소에 키 모양 글자를 두지 않음)
const fakeOpenAI = "sk-" + "proj-" + "Q7f2LmZ9xR4tV8bN1cK6hJ3wY5pD0sGa";

test("키 노출 → 경보 + 비밀값 F", () => {
  const r = quickCode([["main.py", `import openai\nclient = openai.OpenAI(api_key="${fakeOpenAI}")\n`]]);
  assert.deepEqual(r.alarms.map((a) => a.id), [1]);
  assert.equal(r.alarms[0].reissue, true);
  assert.equal(r.grades.find((g) => g.key === "secrets")?.grade, "F");
  assert.equal(r.clear, false);
});

test("문제 없는 코드 → 경보 없음, 비밀값 A", () => {
  const r = quickCode([["app.js", "const key = process.env.API_KEY;\nexport const add = (a, b) => a + b;\n"]]);
  assert.equal(r.alarms.length, 0);
  assert.equal(r.clear, true);
  assert.equal(r.grades.find((g) => g.key === "secrets")?.grade, "A");
});

test("자리표시 키·.env.example는 경보 아님", () => {
  const r = quickCode([[".env.example", "OPENAI_API_KEY=your_key_here\n"]]);
  assert.equal(r.alarms.length, 0);
});

test("값이 채워진 .env → 4번 경보", () => {
  const r = quickCode([[".env", "DB_PASSWORD=" + "s3cr" + "etValue9\n"]]);
  assert.deepEqual(r.alarms.map((a) => a.id), [4]);
});

test("노트북 출력 칸의 키도 찾음", () => {
  const nb = JSON.stringify({ cells: [{ cell_type: "code", source: ["print(k)\n"], outputs: [{ text: [fakeOpenAI] }] }] });
  assert.ok(notebookToCode(nb).includes("# [출력] " + fakeOpenAI));
  assert.deepEqual(quickCode([["a.ipynb", nb]]).alarms.map((a) => a.id), [1]);
});

test("파이썬 splitlines와 같게", () => {
  assert.deepEqual(splitlines("a\r\nb\rc d\n"), ["a", "b", "c", "d"]);
  assert.deepEqual(splitlines(""), []);
});

test("바이너리·상한", () => {
  assert.throws(() => quickCode([["a.py", "x\u0000y"]]));
  assert.equal(quickCode([["img.png", "abc"]]).alarms.length, 0);
});

test("9번: 같은 줄에 SQL 조립 → 경보, 자리표시는 아님, 주석은 무시", () => {
  const bad = quickCode([["db.py", 'def find(q):\n    cur.execute(f"SELECT * FROM t WHERE name = \'{q}\'")\n']]);
  assert.ok(bad.alarms.some((a) => a.id === 9));
  const ok = quickCode([["db.py", 'cur.execute("SELECT * FROM t WHERE name = ?", (q,))\n# cur.execute(f"SELECT {q}")\n']]);
  assert.ok(!ok.alarms.some((a) => a.id === 9));
});

test("29번: 보내는 곳은 호스트·분류만", () => {
  const r = quickCode([["app.js", 'import OpenAI from "openai";\nfetch("https://hooks.slack.com/services/T000/B000/XXXX");\n']]);
  assert.deepEqual(r.sends, [{ host: "api.openai.com", kind: "AI" }, { host: "hooks.slack.com", kind: "메신저·알림" }]);
  assert.ok(!JSON.stringify(r).includes("services/T000"));
});

test("9번만 있으면 앞면은 '키·DB 노출 없음' (9번은 카드 뒷면, 2026-12-01)", () => {
  const r = quickCode([["db.py", 'def find(q):\n    cur.execute(f"SELECT * FROM t WHERE name = \'{q}\'")\n']]);
  assert.ok(r.alarms.some((a) => a.id === 9));
  assert.equal(r.clear, true);
});

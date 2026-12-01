import { test } from "node:test";
import assert from "node:assert/strict";
import { guessFilename, guessInput } from "./scoreInput.ts";

test("주소 한 줄은 주소로, https 없으면 붙임", () => {
  assert.equal(guessInput("https://my-app.vercel.app/")?.url, "https://my-app.vercel.app/");
  assert.equal(guessInput("  ridm.ai  ")?.url, "https://ridm.ai");
  assert.equal(guessInput("   "), null);
});

test("코드는 코드로, 언어를 짐작해 파일 이름", () => {
  assert.equal(guessInput("print('hi')")?.filename, "main.py");
  assert.equal(guessFilename("import os, time\ndef run():\n    pass\n"), "main.py");
  assert.equal(guessFilename("const a = 1;\nfetch(u).then(r => r.json());"), "main.js");
  assert.equal(guessFilename("import x from 'y'\nclass A {\n}\n"), "main.js");
  assert.equal(guessFilename("<!doctype html><html></html>"), "index.html");
  assert.equal(guessFilename('{"cells": []}'), "notebook.ipynb");
  assert.equal(guessInput("a.b c")?.url, undefined); // 띄어쓰기가 있으면 주소 아님
});

test("코드도 주소도 아닌 글은 입력 오류 (2026-11-30)", () => {
  assert.equal(guessInput("안녕하세요")?.error, "코드나 https 주소만");
  assert.equal(guessInput("점검 해 주세요\n부탁")?.error, "코드나 https 주소만");
  assert.equal(guessInput("localhost:3000")?.error, "localhost 주소는 채점 안 됨");
  assert.equal(guessInput("http://127.0.0.1:8000/api")?.error, "localhost 주소는 채점 안 됨");
  assert.equal(guessInput("https://my app.vercel.app")?.error, "주소 형식이 맞지 않음");
  assert.equal(guessInput("my-app.vercel.app 이거요")?.error, "주소 형식이 맞지 않음");
  // 진짜 코드는 그대로 코드
  assert.equal(guessInput("x = 1")?.code, "x = 1");
  assert.equal(guessInput("import os\nprint(os.getcwd())")?.error, undefined);
  assert.equal(guessInput("<div>hi</div>")?.code !== undefined, true);
  assert.equal(guessInput("ridm.ai")?.url, "https://ridm.ai");
  assert.equal(guessInput("sk-proj-" + "a".repeat(30))?.code !== undefined, true); // 키만 붙여 넣어도 점검
  assert.equal(guessInput("KEY: abc")?.code !== undefined, true); // 설정 파일 꼴
});

test("앱 마켓 주소는 채점 안 함 (마켓 페이지를 채점하게 됨, 2026-12-01)", () => {
  for (const u of ["https://apps.apple.com/us/app/boxing-champion-road/id6835700901", "play.google.com/store/apps/details?id=a.b"]) {
    assert.equal(guessInput(u)?.error, "앱 마켓 주소는 채점 안 됨");
  }
  assert.equal(guessInput("https://example.com")?.url, "https://example.com");
});

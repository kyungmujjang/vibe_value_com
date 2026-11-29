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

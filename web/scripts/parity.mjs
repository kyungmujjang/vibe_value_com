// 파이썬·JS 대조용 (eval/parity_js.py가 부름): 입력 JSON → JS 판정 JSON. 개발 전용.
import fs from "node:fs";
import { codeResults, fromPasted, summarize } from "../lib/check/quick.ts";
const [, , inPath, outPath] = process.argv;
const cases = JSON.parse(fs.readFileSync(inPath, "utf8"));
const out = cases.map((c) => {
  try {
    const f = fromPasted(c.files);
    const st = codeResults(f);
    const s = summarize(st, f);
    delete s.seconds;
    return { items: Object.fromEntries(st), summary: s };
  } catch (e) {
    return { error: String(e && e.message || e) };
  }
});
fs.writeFileSync(outPath, JSON.stringify(out));

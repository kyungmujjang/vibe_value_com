// 파이썬·JS 대조용 (eval/parity_js.py가 부름): 입력 JSON → JS 판정 JSON. 개발 전용.
import fs from "node:fs";
import { codeResults, fromPasted, summarize } from "../lib/check/quick.ts";
import { fromZip } from "../lib/check/zip.ts";
const [, , inPath, outPath] = process.argv;
const cases = JSON.parse(fs.readFileSync(inPath, "utf8"));
const out = [];
for (const c of cases) out.push(await (async () => {
  try {
    const zip = c.zip !== undefined;
    const p = zip ? await fromZip(Uint8Array.from(Buffer.from(c.zip, "base64"))) : { files: fromPasted(c.files), git: null };
    const f = p.files;
    const st = codeResults(f, zip, p.git);
    const s = summarize(st, f, null, zip);
    delete s.seconds;
    return { items: Object.fromEntries(st), summary: s };
  } catch (e) {
    return { error: String(e && e.message || e) };
  }
})());
fs.writeFileSync(outPath, JSON.stringify(out));

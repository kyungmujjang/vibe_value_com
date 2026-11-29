import { loadPyodide } from "pyodide";
import fs from "node:fs";
import path from "node:path";
const S = path.dirname(new URL(import.meta.url).pathname);
let t = performance.now();
const py = await loadPyodide();
console.log("load ms", Math.round(performance.now() - t));
function walk(d, base = "") { for (const n of fs.readdirSync(d)) { const p = path.join(d, n), r = base + "/" + n; if (fs.statSync(p).isDirectory()) { py.FS.mkdirTree("/home/pyodide" + r); walk(p, r); } else py.FS.writeFile("/home/pyodide" + r, fs.readFileSync(p)); } }
walk(path.join(S, "py"));
py.FS.writeFile("/home/pyodide/cases.json", fs.readFileSync(path.join(S, "cases.json")));
t = performance.now();
const out = py.runPython(`
import json, time
t0=time.time()
from scanner import quick
from scanner.code_input import CodeInput, CodeFile
from scanner.checks import check_20_readme
from scanner.checks.check_20_readme import find_readme
import_ms=int((time.time()-t0)*1000)
def sig(res):
    s={"alarms": ",".join(str(a["id"]) for a in res["alarms"]) or "-",
       "bad": ",".join(o["name"] for o in res["others"]+res["polish"] if not o["ok"]) or "-",
       "blocked": "yes" if res.get("blocked") else "no"}
    for g in res["grades"]: s["grade:"+g["key"]] = g["grade"] or "-"
    return s
ok=bad=0; msgs=[]; times=[]
for c in json.load(open("cases.json")):
    code=CodeInput([CodeFile(p,t) for p,t in c["files"]], c["complete"], [])
    t1=time.time()
    res=quick.code_results(code)
    if c["readme"] is not None and find_readme(code) is None:
        wr=CodeInput(code.files+[CodeFile("README.md",c["readme"])], code.complete, code.skipped)
        res=[check_20_readme.check(wr) if r.item_id==20 else r for r in res]
    s=sig(quick.summarize(res,"quick_code",code=code))
    times.append(int((time.time()-t1)*1000))
    if s==c["sig"]: ok+=1
    else: bad+=1; msgs.append((c["name"], s, c["sig"]))
json.dumps({"ok":ok,"bad":bad,"msgs":msgs,"import_ms":import_ms,"max_ms":max(times),"sum_ms":sum(times)}, ensure_ascii=False)
`);
console.log(out, "run ms", Math.round(performance.now() - t));

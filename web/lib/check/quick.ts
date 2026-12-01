// 무료 코드 점검 — 브라우저판 (2026-11-29, 사용자 결정). 붙여 넣은 코드는 서버로 보내지 않고 여기서 점검한다.
// 규칙 글자(정규식·목록)는 파이썬 점검기(scanner/)에서 뽑은 rules.gen.json만 쓴다 → 규칙은 한 벌.
// 이 파일은 "어느 규칙을 어떤 순서로 쓰나"만 옮긴 것: scanner/quick.py code_results + summarize (붙여넣기 = complete=False).
// 파이썬과 결과가 같은지는 `python3 -m eval.parity_js`로 실제 파일 수백 개를 넣어 대조한다. 파이썬 쪽 판정을 바꾸면 여기도 같이.
import R from "./rules.gen.json" with { type: "json" };
import { readHistory, tick } from "./git.ts";

/** 카드 뒷면에 보이는 경보 (2026-12-01 사용자, scanner/quick.py BACK_ALARMS와 같게) → 앞면 "키·DB 노출 없음" 판단에서 뺌 */
export const BACK_ALARMS = [9];
export const GIT_TIME_MS = 10_000; // git 기록 읽기·검사 상한 (일꾼 전체 상한 run.ts TIME_LIMIT_MS 안)

export type Status = "통과" | "실패" | "확인 불가" | "해당 없음" | "미점검" | "정보";
type Rx = { source: string; flags: string };
type Src = [string, string];
type Pair = [string, Rx];
const pairs = (x: unknown) => x as Pair[]; // JSON의 [이름, 정규식] 목록

const PASS: Status = "통과", FAIL: Status = "실패", NA: Status = "해당 없음", NC: Status = "미점검", UNK: Status = "확인 불가";

const cache = new Map<string, RegExp>();
function re(r: Rx, extra = ""): RegExp {
  const k = r.source + "\u0000" + r.flags + extra;
  let x = cache.get(k);
  if (!x) { x = new RegExp(r.source, r.flags + extra); cache.set(k, x); }
  x.lastIndex = 0;
  return x;
}
const search = (r: Rx, s: string) => re(r).test(s);
const all = (r: Rx, s: string) => Array.from(s.matchAll(re(r, "g")));
/** 파이썬 re.match: 맨 앞에서만. */
const matchStart = (r: Rx, s: string) => re(r, "y").test(s);
/** 파이썬 re.fullmatch */
const full = (r: Rx, s: string) => new RegExp(`^(?:${r.source})$`, r.flags.replace("m", "")).test(s);
const W = "\\p{L}\\p{N}_";
const escapeRe = (s: string) => s.replace(/[\^$\\.*+?()[\]{}|/]/g, "\\$&");
const cp = (s: string) => Array.from(s); // 파이썬 글자 단위(코드 포인트)

/** 파이썬 str.splitlines() */
export function splitlines(s: string): string[] {
  const out = s.split(/\r\n|[\n\r\u000b\u000c\u001c\u001d\u001e\u0085\u2028\u2029]/);
  if (out.length && out[out.length - 1] === "") out.pop();
  return out;
}
const pyStrip = (s: string) => s.replace(/^[\s\u001c-\u001f\u0085]+|[\s\u001c-\u001f\u0085]+$/gu, "");
const pyLstrip = (s: string) => s.replace(/^[\s\u001c-\u001f\u0085]+/u, "");
const indentOf = (s: string) => s.length - pyLstrip(s).length;
const rfind = (s: string, sub: string, start: number, end: number) => {
  const from = end - sub.length;
  if (from < start) return -1;
  const i = s.lastIndexOf(sub, from);
  return i >= start ? i : -1;
};
const baseName = (p: string) => p.split("/").filter(Boolean).pop() ?? "";
const parts = (p: string) => p.split("/").filter((x) => x && x !== ".");
const suffix = (p: string) => { const n = baseName(p); const i = n.lastIndexOf("."); return i > 0 ? n.slice(i) : ""; };
const endsWithAny = (p: string, ext: readonly string[]) => ext.some((e) => p.endsWith(e));

// ── 입력 (scanner/code_input.py from_pasted) ──
export type CodeFile = { path: string; text: string };
export class CodeInputError extends Error {}

export function notebookToCode(text: string): string {
  let nb: unknown;
  try { nb = JSON.parse(text); } catch { return text; }
  if (!nb || typeof nb !== "object" || Array.isArray(nb) || !("cells" in nb)) return text;
  const cells = (nb as { cells: unknown }).cells;
  if (!Array.isArray(cells)) return text;
  const lines = (v: unknown) => splitlines(Array.isArray(v) ? v.join("") : v ? String(v) : "");
  const out: string[] = [];
  cells.forEach((c, i) => {
    if (!c || typeof c !== "object" || Array.isArray(c)) return;
    const cell = c as Record<string, unknown>;
    const kind = cell.cell_type;
    out.push(`# %% [셀 ${i + 1}: ${kind === undefined ? "None" : String(kind)}]`);
    if (kind === "code") {
      for (const ln of lines(cell.source)) out.push(/^[!%]/.test(pyLstrip(ln)) ? "# " + ln : ln);
      for (const o of (Array.isArray(cell.outputs) ? cell.outputs : [])) {
        if (!o || typeof o !== "object" || Array.isArray(o)) continue;
        const oo = o as Record<string, unknown>;
        const data = oo.data && typeof oo.data === "object" ? (oo.data as Record<string, unknown>) : {};
        const txt = oo.text || data["text/plain"] || "";
        for (const ln of lines(txt)) out.push("# [출력] " + ln);
      }
    } else {
      for (const ln of lines(cell.source)) out.push("# " + ln);
    }
  });
  return out.join("\n") + "\n";
}

/** 점검에서 빼는 경로 (node_modules 등 폴더 안, 그림·글꼴 같은 바이너리 확장자). */
export function skipPath(path: string): boolean {
  const ps = parts(path);
  return ps.slice(0, -1).some((p) => R.input.skipDirs.includes(p)) || R.input.binaryExt.includes(suffix(path).toLowerCase());
}
export const normalize = (path: string, text: string) => (path.toLowerCase().endsWith(".ipynb") ? notebookToCode(text) : text);

export function fromPasted(files: [string, string][]): CodeFile[] {
  const I = R.input;
  if (files.length > I.maxFiles) throw new CodeInputError(`파일이 너무 많음 (${files.length}개 > ${I.maxFiles}개)`);
  const out: CodeFile[] = [];
  let total = 0;
  for (let [path, text] of files) {
    path = path.replace(/\\/g, "/").replace(/^\/+/, "");
    if (parts(path).includes("..")) throw new CodeInputError(`잘못된 파일 이름: ${path}`);
    if (skipPath(path)) continue;
    if (text.includes("\u0000")) throw new CodeInputError(`글자 파일이 아님: ${path}`);
    const size = new TextEncoder().encode(text).length;
    if (size > I.maxFileBytes) throw new CodeInputError(`파일이 너무 큼: ${path} (${Math.floor(size / 1000)}KB)`);
    total += size;
    if (total > I.maxTotalBytes) throw new CodeInputError("전체 크기가 너무 큼");
    out.push({ path, text: normalize(path, text) });
  }
  return out;
}

const isLock = (f: CodeFile) => R.input.lockfiles.includes(baseName(f.path));
const sources = (files: CodeFile[]): Src[] => files.filter((f) => !isLock(f)).map((f) => [f.path, f.text]);

// ── 1·2·3 키 ──
// kXX = 찾은 비밀값 목록 (4번 git 기록에서 "지금 파일에는 없는 키"를 값으로 비교하려고, scanner Findings 지문과 같은 기준)
function k01(srcs: Src[]): string[] {
  const ph = (v: string) => search(R.c01.placeholder, v) || new Set(cp(v).slice(-12)).size <= 2;
  const out: string[] = [];
  for (const [, t] of srcs) {
    for (const [, p] of pairs(R.c01.patterns)) for (const m of all(p, t)) out.push(m[0]);
    for (const [, p] of pairs(R.c01.extra)) for (const m of all(p, t)) if (!ph(m[0])) out.push(m[0]);
  }
  return out;
}
const c01 = (srcs: Src[]): Status => (k01(srcs).length ? FAIL : PASS);

function classifyName(name: string): Rx | null {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  const t = new Set(spaced.toLowerCase().split(/[^A-Za-z0-9]+/).filter(Boolean));
  const low = name.toLowerCase();
  const has = (w: string) => t.has(w) || low.includes(w);
  if (has("kakao") && has("admin")) return R.c02.hex32;
  if (has("kakao") && has("secret")) return R.c02.alnum;
  if (has("naver") && has("secret")) return R.c02.alnum;
  if ((has("portone") || has("iamport") || t.has("imp")) && has("secret")) return R.c02.alnum;
  return null;
}

function k02(srcs: Src[]): string[] {
  const real = (v: string) => !search(R.c02.placeholder, v) && new Set(cp(v)).size > 2;
  const out: string[] = [];
  for (const [, t] of srcs) {
    for (const m of all(R.c02.toss, t)) out.push(m[0]);
    for (const m of all(R.c02.kakaoAk, t)) out.push(m.groups!.val);
    for (const r of [R.c02.namedQuoted, R.c02.namedEnv]) {
      for (const m of all(r, t)) {
        const name = m.groups!.name, val = m.groups!.val;
        const shape = classifyName(name);
        if (shape && full(shape, val) && real(val)) out.push(val);
      }
    }
  }
  return out;
}
const c02 = (srcs: Src[]): Status => (k02(srcs).length ? FAIL : PASS);

function jwtRole(token: string): unknown {
  try {
    const part = token.split(".")[1];
    if (part === undefined) return null;
    const b64 = (part + "=".repeat((4 - (part.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    return payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>).role : null;
  } catch { return null; }
}

function k03(srcs: Src[]): string[] {
  const out: string[] = [];
  for (const [, t] of srcs) {
    for (const m of all(R.c03.jwt, t)) if (jwtRole(m[0]) === "service_role") out.push(m[0]);
    for (const m of all(R.c03.sbSecret, t)) out.push(m[0]);
    if (search(R.c03.serviceAccount, t)) for (const m of all(R.c03.privateKey, t)) out.push(m.groups!.body);
    for (const m of all(R.c03.dbUrl, t)) {
      if (search(R.c03.pwPlaceholder, m.groups!.pw) || matchStart(R.c03.localHost, m.groups!.host)) continue;
      out.push(m[0]);
    }
  }
  return out;
}
const c03 = (srcs: Src[]): Status => (k03(srcs).length ? FAIL : PASS);

// ── 4 .env 파일 + git 기록 (scanner/checks/check_04_secret_files.py check·history_findings) ──
const isSecretFile = (path: string) => {
  const name = baseName(path);
  return (matchStart(R.c04.envName, name) && !search(R.c04.notReal, name)) || (name === "secrets.toml" && parts(path).includes(".streamlit"));
};
const filled = (text: string) => all(R.c04.line, text).some((m) => !matchStart(R.c04.placeholder, pyStrip(m[2].split(" #")[0])));
/** zip·폴더의 `.git`: 객체·refs 파일, 또는 너무 커서 못 읽음. 붙여넣기·`.git` 없음 = null. */
export type GitInput = { files: Map<string, Uint8Array> } | { error: string } | null;

function historyProblems(files: CodeFile[], gitFiles: Map<string, Uint8Array>): [boolean, boolean] {
  const h = readHistory(gitFiles, (typeof performance !== "undefined" ? performance.now() : Date.now()) + GIT_TIME_MS);
  const dec = new TextDecoder();
  let env = false;
  const old: Src[] = [];
  for (const b of h.blobs) {
    const body = h.texts.get(b.sha);
    if (!body || skipPath(b.path) || R.input.lockfiles.includes(baseName(b.path))) continue;
    const text = normalize(b.path, dec.decode(body));
    if (isSecretFile(b.path)) { if (filled(text)) env = true; continue; }
    if (!h.headBlobs.has(b.sha)) old.push([`커밋 ${b.commit}의 ${b.path}`, text]);
  }
  const keys = (s: Src[]) => [...k01(s), ...k02(s), ...k03(s)];
  const now = new Set(keys(sources(files)));
  let gone = false;
  for (const src of old) {
    if (gone || env) break;
    tick();
    gone = keys([src]).some((k) => !now.has(k));
  }
  return [env || gone, h.truncated];
}

function c04(files: CodeFile[], git: GitInput): Status {
  const found = files.some((f) => isSecretFile(f.path) && filled(f.text));
  if (git === null) return found ? FAIL : NC;
  if ("error" in git) return found ? FAIL : UNK;
  let problem: boolean, truncated: boolean;
  try { [problem, truncated] = historyProblems(files, git.files); } catch { return found ? FAIL : UNK; }
  if (found || problem) return FAIL;
  return truncated ? UNK : PASS;
}

// ── 공통: 코드 파일, HTML ──
const codeSrcs = (srcs: Src[]) => srcs.filter(([p]) => endsWithAny(p, R.lite.codeExt));
function selfContainedHtml(srcs: Src[]): boolean {
  if (srcs.length !== 1) return false;
  const [p, t] = srcs[0];
  return /\.html?$/.test(p.toLowerCase()) && !search(R.paths.localScript, t) && !search(R.paths.localImport, t);
}
function htmlEntry(srcs: Src[]): Src | null {
  const c = srcs.filter(([p, t]) => /\.html?$/.test(p.toLowerCase()) && search(R.paths.head, t));
  if (!c.length) return null;
  const key = ([p]: Src): [number, number, string] => [baseName(p).toLowerCase() !== "index.html" ? 1 : 0, p.split("/").length - 1, p];
  return c.reduce((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? a : b;
    return a;
  });
}

// ── 5·11 가벼운 판정 ──
function c05(srcs: Src[], complete: boolean): Status {
  const cs = codeSrcs(srcs);
  if (!cs.some(([, t]) => R.lite.loc5.some((p) => search(p, t)))) return NA;
  if (cs.some(([, t]) => search(R.lite.limitHint, t))) return NC;
  if (!(complete || selfContainedHtml(srcs))) return NC;
  return FAIL;
}

function onlyRegenerates(text: string): boolean {
  if (search(R.lite.loopDelete, text) || new RegExp(`(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))rm\\s+-[a-z]*r|Remove-Item(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))[^\\n]*-Recurse`, "u").test(text)) return false;
  const targets = all(R.lite.rmTarget, text).map((m) => pyStrip(m[1]));
  if (!targets.length) return false;
  const made = all(R.lite.mkdir, text).map((m) => m[1]).join(" ");
  return targets.every((t) => t && new RegExp(`(?<![${W}.])${escapeRe(t)}(?![${W}])`, "u").test(made));
}

function c11(srcs: Src[]): Status {
  const cs = codeSrcs(srcs);
  const bulk = cs.filter(([, t]) => (search(R.lite.bulkDelete, t) || search(R.lite.loopDelete, t)) && !onlyRegenerates(t)).map(([p]) => p);
  if (!bulk.length) {
    const locs = (p: string) => [...R.lite.loc11, ...(p.endsWith(".gs") ? R.lite.loc11gs : [])];
    return cs.some(([p, t]) => locs(p).some((r) => search(r, t))) ? NC : PASS;
  }
  const byPath = new Map(cs);
  return bulk.some((p) => !search(R.lite.confirmHint, byPath.get(p) ?? "")) ? FAIL : NC;
}

// ── 9 인젝션: 같은 줄에 값 끼워 넣기가 보이는 확실한 꼴만 (scanner/quick.py _check_09_lite) ──
function c09(srcs: Src[]): Status {
  const cs = codeSrcs(srcs);
  for (const [, t] of cs) for (const line of splitlines(t)) {
    if (matchStart(R.c09.comment, line)) continue;
    if (R.c09.fail.some(([, p]) => search(p as Rx, line))) return FAIL;
  }
  return cs.some(([, t]) => R.c09.loc.some((p) => search(p, t))) ? NC : PASS;
}

// ── 29 데이터 보내는 곳 (판정 없음, scanner/checks/check_29_data_destinations.py hosts_in_code) ──
const KNOWN = Object.keys(R.c29.known).sort((a, b) => b.length - a.length);
export function category(host: string): string {
  const h = host.toLowerCase();
  for (const k of KNOWN) if (h === k || h.endsWith("." + k)) return (R.c29.known as Record<string, string>)[k];
  return "기타";
}
function hostsInCode(srcs: Src[]): string[] {
  const C = R.c29, found: string[] = [];
  const add = (host: string) => {
    host = host.toLowerCase().replace(/\.+$/, "");
    if (!search(C.reserved, host) && !found.includes(host)) found.push(host);
  };
  for (const [path, text] of srcs) {
    if (!endsWithAny(path, C.codeExt)) continue;
    const lines = splitlines(text);
    lines.forEach((line, i) => {
      if (matchStart(C.comment, line)) return;
      const near = lines.slice(Math.max(0, i - 2), i + 1).join("\n");
      for (const m of all(C.url, line)) if (search(C.netLine, near) || category(m[1]) !== "기타") add(m[1]);
      for (const m of all(C.dbUrl, line)) add(m[1]);
    });
    for (const [p, host] of C.sdks as [Rx, string][]) if (search(p, text)) add(host);
  }
  return found;
}
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function sends(srcs: Src[]): { host: string; kind: string }[] {
  return hostsInCode(srcs).map((host) => ({ host, kind: category(host) }))
    .sort((a, b) => Number(a.kind === "기타") - Number(b.kind === "기타") || cmp(a.kind, b.kind) || cmp(a.host, b.host));
}

// ── 8 넓은 권한 ──
function c08(srcs: Src[], complete: boolean): Status {
  const C = R.c08;
  let declared = false;
  for (const [path, text] of srcs) {
    if (C.docExt.includes(suffix(path).toLowerCase()) || search(C.testFile, path)) continue;
    const name = baseName(path), ps = parts(path);
    const workflow = ps[0] === ".github" && ps[1] === "workflows";
    if (name in C.configFiles || workflow) declared = true;
    const spans = /\.(py|ipynb)$/.test(path) ? all(C.pyDoc, text).map((m) => [m.index!, m.index! + m[0].length]) : [];
    const inComment = (pos: number) => {
      if (spans.some(([a, b]) => a <= pos && pos < b)) return true;
      const start = rfind(text, "\n", 0, pos) + 1;
      return matchStart(C.commentLine, text.slice(start, pos + 1));
    };
    const applies = (kind: string) => {
      if (kind === "Tauri") return name === "tauri.conf.json" || ps.includes("capabilities");
      if (kind === "Electron") return search(C.electron, text);
      if (kind === "Deno" || kind === "Docker") return C.scriptFiles.includes(name) || C.scriptExt.includes(suffix(path).toLowerCase());
      if (kind === "GitHub Actions") return workflow;
      return true;
    };
    for (const [kind, p] of pairs(C.broad)) {
      if (!applies(kind)) continue;
      if (all(p, text).some((m) => !inComment(m.index!))) return FAIL;
    }
    for (const [kind, p] of pairs(C.declared)) {
      if (kind === "GitHub Actions 권한" && !applies("GitHub Actions")) continue;
      if (all(p, text).some((m) => !inComment(m.index!))) declared = true;
    }
  }
  if (declared) return PASS;
  return complete ? NA : NC;
}

// ── 19 내 개인정보, 21 다른 PC ──
function localPaths(text: string): string[] {
  return all(R.paths.local, text).map((m) => m[1]).filter((u) => !R.paths.placeholderUsers.includes(u.toLowerCase()));
}

function publicContact(text: string, pos: number): boolean {
  let start = rfind(text, "\n", 0, pos);
  for (let i = 0; i < 2; i++) start = rfind(text, "\n", 0, Math.max(0, start));
  let end = pos;
  for (let i = 0; i < 3; i++) { const n = text.indexOf("\n", end + 1); end = n === -1 ? text.length : n; }
  return search(R.c19.contactHint, text.slice(Math.max(0, start), end));
}

function c19(srcs: Src[]): Status {
  const C = R.c19;
  const fake = (a: string, b: string) => C.fakePhone.some(([x, y]) => x === a && y === b) || new Set(cp(a + b)).size === 1;
  for (const [, text] of srcs) {
    const found: string[] = [];
    for (const m of all(C.email, text)) {
      const user = m[1], domain = m[2], tld = m[3].toLowerCase(), at = m.index!;
      const before = text.slice(Math.max(0, at - 3), at);
      if (C.fileTld.includes(tld) || search(C.reserved, domain) || matchStart(C.noreplyUser, user) || before.endsWith("//") || user.includes(":")) continue;
      if (before.endsWith(":") && text.slice(Math.max(0, at - 80), at).includes("://")) continue;
      if (publicContact(text, at)) continue;
      found.push("이메일");
    }
    for (const m of all(C.phone, text)) if (!fake(m[2], m[3])) found.push("휴대폰");
    for (const _ of localPaths(text)) found.push("경로");
    const phones = new Set(all(C.phone, text).filter((m) => !fake(m[2], m[3])).map((m) => m[0]));
    const emails = new Set(all(C.email, text).map((m) => m[0].toLowerCase()));
    const listing = new Set<string>();
    if (phones.size >= C.listingMin) listing.add("휴대폰");
    if (emails.size >= C.listingMin) listing.add("이메일");
    if (found.some((k) => !listing.has(k))) return FAIL;
  }
  return PASS;
}

const find = (files: CodeFile[], name: string) => files.filter((f) => baseName(f.path) === name);
const stem = (p: string) => { const n = baseName(p); const s = suffix(p); return s ? n.slice(0, -s.length) : n; };

/** 외부 패키지 이름 (scanner/checks/check_21_portability.py external_imports). */
function externalImports(files: CodeFile[]): string[] {
  const C = R.c21, PY = R.input.pyExt, JS = R.input.jsExt;
  const local = new Set<string>([...files.filter((f) => endsWithAny(f.path, PY)).map((f) => stem(f.path)),
    ...files.filter((f) => parts(f.path).length > 1).map((f) => parts(f.path)[0])]);
  const found: string[] = [];
  for (const f of files) {
    if (isLock(f)) continue;
    if (endsWithAny(f.path, JS)) {
      for (const m of all(C.jsImport, f.text)) {
        const spec = m[1];
        if (["http:", "https:", "node:", "data:", "/", "~", "@/", "#"].some((p) => spec.startsWith(p))) continue;
        const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
        if (!C.nodeBuiltins.includes(name)) found.push(name);
      }
    } else if (endsWithAny(f.path, PY)) {
      for (const m of all(C.pyImport, f.text)) {
        const mod = m[1] || m[2];
        if (!C.stdlib.includes(mod) && !local.has(mod) && mod !== "__future__") found.push(mod);
      }
    }
  }
  return [...new Set(found)];
}

function c21(files: CodeFile[], srcs: Src[], complete: boolean): Status {
  if (srcs.some(([, t]) => localPaths(t).length > 0)) return FAIL;
  if (!complete) return PASS;
  const hasList = R.c21.depLists.some((n) => find(files, n).length > 0)
    || files.some((f) => f.path.endsWith(".ipynb") && search(R.c21.pipInNotebook, f.text));
  return externalImports(files).length && !hasList ? FAIL : PASS;
}

function c13(files: CodeFile[], complete: boolean): Status {
  const C = R.c13;
  const results: boolean[] = []; // lockfile 있음?
  const npmDeps = find(files, "package.json").some((f) => {
    try { const d = JSON.parse(f.text); return d && typeof d === "object" && !Array.isArray(d) && (truthy(d.dependencies) || truthy(d.devDependencies)); } catch { return false; }
  });
  const has = (names: string[]) => names.some((n) => find(files, n).length > 0);
  if (npmDeps) results.push(has(C.npmLocks));
  const reqs: string[] = [];
  for (const f of files) {
    if (!full(C.reqFile, baseName(f.path))) continue;
    for (const raw of splitlines(f.text)) {
      const line = pyStrip(raw.split("#")[0]);
      if (line && !["-", "git+", "http"].some((p) => line.startsWith(p))) reqs.push(line);
    }
  }
  const pyproject = find(files, "pyproject.toml").length > 0 || find(files, "Pipfile").length > 0;
  if (reqs.length || pyproject) results.push(has(C.pyLocks) || (reqs.length > 0 && reqs.every((r) => r.includes("=="))));
  if (!results.length) {
    if (!externalImports(files).length) return NA;
    return complete ? FAIL : "확인 불가";
  }
  if (results.every(Boolean)) return PASS;
  return complete ? FAIL : "확인 불가";
}
/** 파이썬 참거짓 (빈 객체·빈 배열·빈 글자는 거짓) */
const truthy = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v && typeof v === "object" ? Object.keys(v).length > 0 : Boolean(v));

function c20(files: CodeFile[], complete: boolean): Status {
  if (!complete) return NC;
  const tops = files.filter((f) => parts(f.path).length === 1 && search(R.c20.readme, baseName(f.path)));
  if (!tops.length) return FAIL;
  tops.sort((a, b) => {
    const ka = baseName(a.path).toLowerCase().endsWith(".md") ? 0 : 1, kb = baseName(b.path).toLowerCase().endsWith(".md") ? 0 : 1;
    return ka !== kb ? ka - kb : a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
  });
  return search(R.c20.runHint, tops[0].text) ? PASS : FAIL;
}

// ── 24 제목·미리보기 (HTML 글자) ──
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", hellip: "…", ndash: "–", mdash: "—", copy: "©", reg: "®", trade: "™" };
export function unescapeHtml(s: string): string {
  return s.replace(/&(#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);?/g, (all, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "�";
    }
    return e in ENT ? ENT[e] : all;
  });
}

function c24(html: string): Status {
  const C = R.c24;
  const t = re(C.title).exec(html);
  const title = t ? pyStrip(unescapeHtml(t[1])) : null;
  const og: Record<string, string> = {};
  for (const tag of all(C.meta, html)) {
    const attrs: Record<string, string> = {};
    for (const a of all(C.attr, tag[0])) attrs[a[1].toLowerCase()] = a[2] || a[3] || a[4] || "";
    const key = (attrs.property || attrs.name || "").toLowerCase();
    if (key.startsWith("og:") && !(key in og)) og[key] = pyStrip(unescapeHtml(attrs.content || ""));
  }
  const bad = title === null || C.defaultTitles.includes(title.toLowerCase()) || !og["og:title"] || !og["og:image"];
  return bad ? FAIL : PASS;
}

// ── 30 에러 삼키기 ──
function pyHits(text: string): boolean {
  const C = R.c30, lines = splitlines(text);
  for (let i = 0; i < lines.length; i++) {
    const m = re(C.pyExcept).exec(lines[i]);
    if (!m) continue;
    const indent = m[1].length, rest = pyStrip(m[2]);
    if (rest) {
      if (!matchStart(C.pyEmpty, rest)) continue;
    } else {
      const body: string[] = [];
      for (const nxt of lines.slice(i + 1)) {
        const s = pyStrip(nxt);
        if (!s) continue;
        if (s.startsWith("#")) { body.push(s); continue; }
        if (indentOf(nxt) <= indent) break;
        body.push(s);
      }
      if (!body.length || !body.every((b) => matchStart(C.pyEmpty, b))) continue;
    }
    for (let j = i - 1; j > Math.max(-1, i - C.lookback); j--) {
      const s = lines[j], st = pyStrip(s);
      if (st && indentOf(s) === indent && st.startsWith("try")) {
        if (search(C.io, lines.slice(j, i).join("\n"))) return true;
        break;
      }
      if (st && indentOf(s) < indent) break;
    }
  }
  return false;
}

function jsHits(text: string): boolean {
  for (const m of all(R.c30.jsEmptyCatch, text)) {
    const start = rfind(text, "try", Math.max(0, m.index! - R.c30.tryWindow), m.index!);
    if (start !== -1 && search(R.c30.io, text.slice(start, m.index!))) return true;
  }
  return false;
}

function c30(srcs: Src[]): Status {
  const C = R.c30;
  const cs = srcs.filter(([p]) => endsWithAny(p, [...C.pyExt, ...C.jsExt]));
  if (!cs.length) return NC;
  return cs.some(([p, t]) => (endsWithAny(p, C.pyExt) ? pyHits(t) : jsHits(t))) ? FAIL : PASS;
}

// ── 31 사업자 정보 (붙여넣기: 없음을 단정하지 않음) ──
function hasBizNo(text: string): boolean {
  if (search(R.c31.ftcLink, text)) return true;
  for (const m of all(R.c31.bizLabel, text)) {
    const end = m.index! + m[0].length;
    const r = re(R.c31.bizNo, "g");
    r.lastIndex = end;
    if (r.exec(text.slice(0, end + R.c31.labelWindow))) return true;
  }
  return false;
}

function c31(srcs: Src[], complete: boolean): Status {
  const texts = srcs.map(([, t]) => t);
  if (!texts.length) return NC;
  if (!pairs(R.c31.payment).some(([, p]) => texts.some((t) => search(p, t)))) return NA;
  if (texts.reduce((n, t) => n + all(R.c31.hangul, t).length, 0) < 20) return NA;
  if (texts.some(hasBizNo)) return PASS;
  return complete ? FAIL : NC;
}

// ── 결과 묶기 (scanner/quick.py summarize + scanner/grades.py) ──
export type Grade = "S" | "A" | "B" | "C" | "F";
export type QuickResult = {
  mode: "quick_code"; seconds: number | null;
  alarms: { id: number; title: string; reissue: boolean }[]; clear: boolean; blocked: boolean;
  grades: { key: string; name: string; grade: Grade | null; why: string }[];
  others: { name: string; ok: boolean }[]; polish: { name: string; ok: boolean }[];
  sends?: { host: string; kind: string }[]; sends_more?: number;
};

export function codeResults(files: CodeFile[], complete = false, git: GitInput = null): Map<number, Status> {
  const srcs = sources(files);
  const st = new Map<number, Status>([
    [1, c01(srcs)], [2, c02(srcs)], [3, c03(srcs)], [4, c04(files, git)], [5, c05(srcs, complete)], [8, c08(srcs, complete)], [9, c09(srcs)],
    [11, c11(srcs)], [19, c19(srcs)], [21, c21(files, srcs, complete)], [30, c30(srcs)], [31, c31(srcs, complete)],
    [29, srcs.some(([p]) => endsWithAny(p, R.c29.codeExt)) ? "정보" : NC],
  ]);
  if (complete) { st.set(13, c13(files, complete)); st.set(20, c20(files, complete)); }
  const entry = htmlEntry(srcs);
  if (entry) st.set(24, c24(entry[1]));
  return st;
}

export function summarize(st: Map<number, Status>, files: CodeFile[], seconds: number | null = null, complete = false): QuickResult {
  const S = R.summary;
  const fails = new Set([...st].filter(([, s]) => s === FAIL).map(([i]) => i));
  const alarms = S.alarmItems.filter((i) => fails.has(i)).map((i) => ({ id: i, title: (S.alarmTitles as Record<string, string>)[String(i)], reissue: S.keyItems.includes(i) }));
  const ok = (s: Status | undefined): boolean | null => (s === undefined || s === NC || s === "확인 불가" ? null : s === NA ? true : s === PASS);
  type G = { key: string; name: string; grade: Grade | null; why: string };
  type Cell = { name: string; ok: boolean | null; bonus?: boolean };
  // scanner/grades.py grade_cells·missing_note·why 와 같게
  const gradeCells = (cells: Cell[], alarm = false): Grade | null => {
    if (alarm) return "F";
    const req = cells.filter((c) => !c.bonus);
    const missing = req.filter((c) => c.ok === false).length;
    if (missing >= 3) return "C";
    if (missing) return "B";
    if (req.some((c) => c.ok === null)) return null;
    const bonus = cells.filter((c) => c.bonus);
    return bonus.length && bonus.every((c) => c.ok === true) ? "S" : "A";
  };
  const missingNote = (cells: Cell[]) => { const m = cells.filter((c) => c.ok === false && !c.bonus).map((c) => c.name); return m.length ? m.join(" · ") + " 빠짐" : ""; };
  const why = (grade: Grade | null, note: string, cells: Cell[]) => {
    if (grade === "B" || grade === "C" || grade === "F") return note;
    if (grade === "A") { const m = cells.filter((c) => c.ok === false).map((c) => c.name); return m.length ? "S까지 " + m.join(" · ") : ""; }
    return "";
  };
  const group = (key: string, name: string, grade: Grade | null, cells: Cell[], note: string): G => ({ key, name, grade, why: why(grade, note, cells) });
  const groups: G[] = [];
  const s5 = st.get(5);
  if (s5 !== undefined && s5 !== NA) groups.push(s5 === FAIL ? group("ai_cost", "AI 비용", "F", [{ name: "제한 단서", ok: false }], "제한 0개") : group("ai_cost", "AI 비용", null, [], "정밀 점검에서"));
  const keyAlarm = S.keyItems.some((i) => fails.has(i));
  // scanner/grades.py secrets_group: 칸 = 키 노출 없음 (+환경 변수로 읽음) (+프로젝트 전체면 .gitignore에 .env, 보너스 .env.example)
  const readsEnv = files.some((f) => search(S.readsEnv, f.text));
  const cells: Cell[] = [{ name: "키 노출 없음", ok: !keyAlarm }, ...(readsEnv ? [{ name: "환경 변수로 읽음", ok: true }] : [])];
  if (complete) {
    const gi = files.find((f) => baseName(f.path) === ".gitignore");
    cells.push({ name: ".gitignore에 .env", ok: gi ? search(S.gitignoreEnv, gi.text) : false });
    if (readsEnv) cells.push({ name: ".env.example", ok: files.some((f) => S.envExamples.includes(baseName(f.path))), bonus: true });
  }
  const sg = gradeCells(cells, keyAlarm);
  groups.push(group("secrets", "비밀값 관리", sg, cells, keyAlarm ? "키 노출" : missingNote(cells)));
  const stab: Cell[] = [{ name: "에러 처리", ok: ok(st.get(30)) }, { name: "버전 고정", ok: ok(st.get(13)) }, { name: "다른 PC 실행", ok: ok(st.get(21)) },
    { name: "README 실행법", ok: ok(st.get(20)), bonus: true }];
  groups.push(group("stability", "실행 안정성", gradeCells(stab), stab, missingNote(stab)));
  const s31 = st.get(31);
  if (s31 !== undefined && s31 !== NA) {
    groups.push(s31 === FAIL ? group("business", "사업자 정보", "F", [{ name: "사업자등록번호", ok: false }], "사업자등록번호 없음")
      : s31 === PASS ? group("business", "사업자 정보", "A", [{ name: "사업자등록번호", ok: true }], "") : group("business", "사업자 정보", null, [], "확인 불가"));
  }
  const order: Record<string, number> = { F: 0, C: 1, B: 2, A: 3, S: 4, null: 5 };
  groups.sort((a, b) => order[String(a.grade)] - order[String(b.grade)]);
  const pf = (m: Record<string, string>) => Object.entries(m).filter(([i]) => st.get(+i) === PASS || st.get(+i) === FAIL).map(([i, name]) => ({ name, ok: st.get(+i) === PASS }));
  const unknownAlarm = S.alarmItems.some((i) => !BACK_ALARMS.includes(i) && st.get(i) === "확인 불가");
  const hosts = sends(sources(files));
  return { mode: "quick_code", seconds, alarms, clear: !alarms.some((a) => !BACK_ALARMS.includes(a.id)) && !unknownAlarm, blocked: false, grades: groups, others: pf(S.otherTitles), polish: pf(S.polishTitles),
    sends: hosts.slice(0, R.c29.sendsMax), sends_more: Math.max(0, hosts.length - R.c29.sendsMax) };
}

/** 프로젝트 전체(zip·폴더) 점검: complete=True (lockfile·README·의존성 목록이 없다고 단정할 수 있음). */
export function quickProject(files: CodeFile[], git: GitInput = null): QuickResult {
  const t = typeof performance !== "undefined" ? performance.now() : Date.now();
  const st = codeResults(files, true, git);
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  return summarize(st, files, Math.round(now - t) / 1000, true);
}

/** 붙여 넣은 코드 점검 (브라우저 안). 입력 상한을 넘으면 CodeInputError. */
export function quickCode(files: [string, string][]): QuickResult {
  const t = typeof performance !== "undefined" ? performance.now() : Date.now();
  const f = fromPasted(files);
  const st = codeResults(f);
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  return summarize(st, f, Math.round(now - t) / 1000);
}

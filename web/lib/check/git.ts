// git 기록 읽기 — 브라우저판 (2026-12-01, 무료 4번). scanner/git_history.py와 같은 규칙·상한·순서.
// zip·폴더 안 `.git`은 신뢰하지 않는 입력: git 명령도 설정 파일(config·hooks·index)도 쓰지 않고, 객체·refs 글자만 메모리에서 읽는다.
// 묶음(pack) 안의 압축 흐름은 끝 위치를 알아야 해서 브라우저 DecompressionStream 대신 여기서 직접 푼다(zlib = 머리 2바이트 + deflate + adler32).
import R from "./rules.gen.json" with { type: "json" };

const G = R.git;
export class GitReadError extends Error {}

// 시간 상한 (브라우저판만, 2026-12-01): 아주 큰 기록은 4번만 확인 불가로 두고 나머지 결과는 냄. 파이썬판엔 없음(서버·평가용).
let deadline = Infinity;
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
export function tick() { if (now() > deadline) throw new GitReadError("git 기록 읽기 시간 초과"); }

/** `.git` 안에서 읽을 파일만 (설정·훅·index는 읽지 않음). */
export function wanted(rel: string): boolean {
  if (rel === "HEAD" || rel === "packed-refs") return true;
  const ps = rel.split("/").filter((x) => x && x !== ".");
  if (!ps.length) return false;
  if (ps[0] === "refs") return true;
  if (ps[0] === "objects") {
    if (ps.length === 3 && /^[0-9a-f]{2}$/.test(ps[1]) && /^[0-9a-f]{38}$/.test(ps[2])) return true;
    return ps.length === 3 && ps[1] === "pack" && ps[2].endsWith(".pack");
  }
  return false;
}

class Budget {
  inflated = 0;
  objects = 0;
  add(n: number) {
    this.inflated += n;
    if (this.inflated > G.maxInflated) throw new GitReadError("git 기록이 너무 큼 (풀어 낸 크기 상한)");
  }
}

// ── zlib 풀기 (RFC 1950·1951) ──
const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
type Huff = { count: Uint16Array; symbol: Uint16Array };
const BROKEN = () => new GitReadError("깨진 압축 객체");
const CUT = () => new GitReadError("묶음 파일이 중간에 끊김");

function huff(lengths: ArrayLike<number>, n: number): Huff {
  const count = new Uint16Array(16), symbol = new Uint16Array(n), offs = new Uint16Array(16);
  for (let i = 0; i < n; i++) count[lengths[i]]++;
  count[0] = 0;
  let left = 1;
  for (let len = 1; len < 16; len++) { left = left * 2 - count[len]; if (left < 0) throw BROKEN(); } // 과다 할당된 부호
  for (let len = 1; len < 15; len++) offs[len + 1] = offs[len] + count[len];
  for (let i = 0; i < n; i++) if (lengths[i]) symbol[offs[lengths[i]]++] = i;
  return { count, symbol };
}
let FIXED: [Huff, Huff] | null = null;
function fixed(): [Huff, Huff] {
  if (!FIXED) {
    const l = new Uint8Array(288);
    l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288);
    FIXED = [huff(l, 288), huff(new Uint8Array(30).fill(5), 30)];
  }
  return FIXED;
}

/** pos부터 zlib 흐름 하나 → [내용(keep=false면 null), 흐름 다음 위치]. keep이면 내용이 limit을 넘을 때 오류. */
export function inflateAt(buf: Uint8Array, pos: number, limit: number, budget: Budget, keep = true): [Uint8Array | null, number] {
  let p = pos, bitbuf = 0, bitcnt = 0;
  const byte = () => { if (p >= buf.length) throw CUT(); return buf[p++]; };
  const bits = (n: number) => {
    while (bitcnt < n) { bitbuf |= byte() << bitcnt; bitcnt += 8; }
    const v = bitbuf & ((1 << n) - 1);
    bitbuf >>>= n; bitcnt -= n;
    return v;
  };
  const cmf = byte(), flg = byte();
  if ((cmf & 15) !== 8 || (cmf >> 4) > 7 || ((cmf << 8) | flg) % 31 !== 0 || flg & 32) throw BROKEN();
  // 출력: keep=false면 뒤 32KB만 남기며 풂 (큰 파일 건너뛰기)
  let out = new Uint8Array(1 << 16), len = 0, total = 0, a = 1, b = 0, sumAt = 0, counted = 0;
  const adler = (to: number) => {
    for (let i = sumAt; i < to; ) {
      const end = Math.min(to, i + 3800);
      for (; i < end; i++) { a += out[i]; b += a; }
      a %= 65521; b %= 65521;
    }
    sumAt = to;
  };
  const room = (n: number) => {
    if (len + n <= out.length) return;
    if (!keep && len > 1 << 20) {
      adler(len);
      out.copyWithin(0, len - 32768, len); len = 32768; sumAt = len;
      if (len + n <= out.length) return;
    }
    let size = out.length * 2;
    while (size < len + n) size *= 2;
    const bigger = new Uint8Array(size); bigger.set(out.subarray(0, len)); out = bigger;
  };
  // 풀어 낸 양: 64KB마다 합계 상한(압축 폭탄), keep이면 머리글 크기 넘음도 바로
  const grew = () => {
    if (keep && total > limit) throw new GitReadError("객체 크기가 머리글과 다름");
    if (total - counted >= 1 << 16) { budget.add(total - counted); counted = total; }
  };
  const decode = (h: Huff) => {
    let code = 0, first = 0, index = 0;
    for (let l = 1; l < 16; l++) {
      code |= bits(1);
      const c = h.count[l];
      if (code - c < first) return h.symbol[index + (code - first)];
      index += c; first += c; first <<= 1; code <<= 1;
    }
    throw BROKEN();
  };
  let last = 0;
  while (!last) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      bitbuf = 0; bitcnt = 0;
      const n = byte() | (byte() << 8), nn = byte() | (byte() << 8);
      if (n !== (~nn & 0xffff)) throw BROKEN();
      if (p + n > buf.length) throw CUT();
      room(n); out.set(buf.subarray(p, p + n), len); len += n; total += n; p += n; grew();
      continue;
    }
    let lit: Huff, dist: Huff;
    if (type === 1) [lit, dist] = fixed();
    else if (type === 2) {
      const nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4;
      if (nlen > 286 || ndist > 30) throw BROKEN();
      const cl = new Uint8Array(19);
      for (let i = 0; i < ncode; i++) cl[CLORDER[i]] = bits(3);
      const clh = huff(cl, 19), lengths = new Uint8Array(nlen + ndist);
      for (let i = 0; i < nlen + ndist; ) {
        const sym = decode(clh);
        if (sym < 16) { lengths[i++] = sym; continue; }
        let rep = 0, val = 0;
        if (sym === 16) { if (!i) throw BROKEN(); val = lengths[i - 1]; rep = 3 + bits(2); }
        else if (sym === 17) rep = 3 + bits(3);
        else rep = 11 + bits(7);
        if (i + rep > nlen + ndist) throw BROKEN();
        while (rep--) lengths[i++] = val;
      }
      if (!lengths[256]) throw BROKEN();
      lit = huff(lengths.subarray(0, nlen), nlen); dist = huff(lengths.subarray(nlen), ndist);
    } else throw BROKEN();
    for (;;) {
      const sym = decode(lit);
      if (sym < 256) { room(1); out[len++] = sym; total++; grew(); continue; }
      if (sym === 256) break;
      const li = sym - 257;
      if (li >= 29) throw BROKEN();
      const n = LBASE[li] + bits(LEXT[li]);
      const di = decode(dist);
      if (di >= 30) throw BROKEN();
      const d = DBASE[di] + bits(DEXT[di]);
      if (d > len) throw BROKEN();
      room(n);
      for (let k = 0; k < n; k++, len++) out[len] = out[len - d];
      total += n;
      grew();
    }
  }
  adler(len);
  bitbuf = 0; bitcnt = 0;
  const want = ((byte() << 24) | (byte() << 16) | (byte() << 8) | byte()) >>> 0;
  if (want !== (((b << 16) | a) >>> 0)) throw BROKEN();
  budget.add(total - counted);
  if (keep && total > limit) throw new GitReadError("객체 크기가 머리글과 다름");
  return [keep ? out.slice(0, len) : null, p];
}

// ── SHA-1 (객체 이름) ──
function sha1(parts: Uint8Array[]): string {
  const total = parts.reduce((n, x) => n + x.length, 0);
  const padded = new Uint8Array(((total + 9 + 63) >> 6) << 6);
  let o = 0;
  for (const x of parts) { padded.set(x, o); o += x.length; }
  padded[total] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor(total / 2 ** 29)); dv.setUint32(padded.length - 4, (total << 3) >>> 0);
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  return [h0, h1, h2, h3, h4].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
const enc = new TextEncoder();
const objSha = (kind: string, body: Uint8Array) => sha1([enc.encode(`${kind} ${body.length}\u0000`), body]);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

// ── delta ──
function deltaSize(d: Uint8Array, i: number): [number, number] {
  let size = 0, shift = 0;
  for (;;) {
    if (i >= d.length) throw new GitReadError("깨진 delta");
    const b = d[i++];
    size += (b & 0x7f) * 2 ** shift; shift += 7;
    if (!(b & 0x80)) return [size, i];
  }
}
function applyDelta(base: Uint8Array, delta: Uint8Array): Uint8Array {
  let [src, i] = deltaSize(delta, 0);
  const [dst, j] = deltaSize(delta, i);
  i = j;
  if (src !== base.length || dst > G.maxInflated) throw new GitReadError("delta 기준 크기가 다름");
  const out = new Uint8Array(dst);
  let o = 0;
  const at = (k: number) => { if (k >= delta.length) throw new GitReadError("깨진 delta"); return delta[k]; };
  while (i < delta.length) {
    const op = delta[i++];
    if (op & 0x80) {
      let off = 0, size = 0;
      for (let k = 0; k < 4; k++) if (op & (1 << k)) off += at(i++) * 2 ** (8 * k);
      for (let k = 0; k < 3; k++) if (op & (1 << (4 + k))) size |= at(i++) << (8 * k);
      size = size || 0x10000;
      if (off + size > base.length) throw new GitReadError("delta가 기준 밖을 가리킴");
      if (o + size > dst) throw new GitReadError("delta 결과가 너무 큼");
      out.set(base.subarray(off, off + size), o); o += size;
    } else if (op) {
      if (o + op > dst) throw new GitReadError("delta 결과가 너무 큼");
      if (i + op > delta.length) throw new GitReadError("delta 결과 크기가 다름");
      out.set(delta.subarray(i, i + op), o); o += op; i += op;
    } else throw new GitReadError("깨진 delta 명령");
  }
  if (o !== dst) throw new GitReadError("delta 결과 크기가 다름");
  return out;
}

// ── 객체 모음 ──
const TYPES: Record<number, string> = { 1: "commit", 2: "tree", 3: "blob", 4: "tag" };
type Obj = [string, Uint8Array | null]; // 종류, 내용 (null = 너무 커서 버림)
type Store = { objects: Map<string, Obj>; refs: string[] };

function readPack(data: Uint8Array, store: Store, budget: Budget) {
  const byte = (k: number) => { if (k >= data.length) throw CUT(); return data[k]; };
  if (data.length < 12 || lat(data.subarray(0, 4)) !== "PACK") throw new GitReadError("묶음 파일 형식이 아님");
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const ver = dv.getUint32(4);
  if (ver !== 2 && ver !== 3) throw new GitReadError("묶음 파일 형식이 아님");
  const count = dv.getUint32(8);
  budget.objects += count;
  if (budget.objects > G.maxObjects) throw new GitReadError("git 객체가 너무 많음");
  let pos = 12;
  const raw = new Map<number, [number, number | string | null, Uint8Array | null]>();
  for (let n = 0; n < count; n++) {
    if ((n & 63) === 0) tick();
    const at = pos;
    let b = byte(pos++);
    const kind = (b >> 4) & 7;
    let size = b & 15, shift = 4;
    while (b & 0x80) { b = byte(pos++); size += (b & 0x7f) * 2 ** shift; shift += 7; }
    let base: number | string | null = null;
    if (kind === 6) {
      b = byte(pos++);
      let off = b & 0x7f;
      while (b & 0x80) { b = byte(pos++); off = (off + 1) * 128 + (b & 0x7f); }
      base = at - off;
    } else if (kind === 7) {
      base = hex(data.subarray(pos, pos + 20)); pos += 20;
    } else if (!(kind in TYPES)) throw new GitReadError("모르는 객체 종류");
    const keep = !(kind === 3 && size > G.maxBlob);
    const [body, next] = inflateAt(data, pos, size, budget, keep);
    pos = next;
    raw.set(at, [kind, base, keep ? body : null]);
  }
  const resolved = new Map<number, Obj>(), shaAt = new Map<string, number>();
  const MISSING = Symbol("missing");
  const resolve = (at: number, depth = 0): Obj => {
    const done = resolved.get(at);
    if (done) return done;
    if (depth > G.maxDelta) throw new GitReadError("delta 사슬이 너무 깊음");
    const [kind, base, body] = raw.get(at)!;
    let res: Obj;
    if (kind in TYPES) res = [TYPES[kind], body];
    else {
      let bk: Obj;
      if (typeof base === "number") {
        if (!raw.has(base)) throw new GitReadError("delta 기준을 못 찾음");
        bk = resolve(base, depth + 1);
      } else if (shaAt.has(base as string)) bk = resolve(shaAt.get(base as string)!, depth + 1);
      else if (store.objects.has(base as string)) bk = store.objects.get(base as string)!;
      else throw MISSING;
      if (bk[1] === null || body === null) res = [bk[0], null];
      else {
        const full = applyDelta(bk[1], body);
        budget.add(full.length);
        res = [bk[0], bk[0] === "blob" && full.length > G.maxBlob ? null : full];
      }
    }
    resolved.set(at, res);
    return res;
  };
  let pending = [...raw.keys()];
  while (pending.length) {
    const left: number[] = [];
    for (const at of pending) {
      let r: Obj;
      try { r = resolve(at); } catch (e) { if (e === MISSING) { left.push(at); continue; } throw e; }
      if (r[1] !== null) {
        const sha = objSha(r[0], r[1]);
        shaAt.set(sha, at);
        store.objects.set(sha, r);
      }
    }
    if (left.length === pending.length) throw new GitReadError("delta 기준 객체가 없음 (얕은 복사본일 수 있음)");
    pending = left;
  }
}

const SHA = /^[0-9a-f]{40}$/;
const dec = new TextDecoder();
const L1 = new TextDecoder("latin1");
const lat = (b: Uint8Array) => L1.decode(b); // 한 바이트 = 한 글자 (ASCII 비교용)
const strip = (s: string) => s.replace(/^[ \t\n\r\v\f]+|[ \t\n\r\v\f]+$/g, "");
const blines = (s: string) => { const x = s.split(/\r\n|\r|\n/); if (x.length && x[x.length - 1] === "") x.pop(); return x; };

function parseRefs(files: Map<string, Uint8Array>): string[] {
  const shas: string[] = [];
  for (const [rel, data] of files) if (rel.startsWith("refs/") && SHA.test(strip(lat(data)))) shas.push(strip(lat(data)));
  const packed = files.has("packed-refs") ? blines(lat(files.get("packed-refs")!)) : [];
  for (const line of packed) {
    if (SHA.test(line.slice(0, 40))) shas.push(line.slice(0, 40));
    else if (line.startsWith("^") && SHA.test(line.slice(1, 41))) shas.push(line.slice(1, 41));
  }
  const head = files.has("HEAD") ? strip(lat(files.get("HEAD")!)) : "";
  if (SHA.test(head)) shas.unshift(head);
  else if (head.startsWith("ref: ")) {
    const t = files.get(head.slice(5));
    const target = t ? strip(lat(t)) : "";
    if (SHA.test(target)) shas.unshift(target);
    else for (const line of packed) if (strip(line.slice(41)) === head.slice(5) && SHA.test(line.slice(0, 40))) shas.unshift(line.slice(0, 40));
  }
  return [...new Set(shas)];
}

function load(files: Map<string, Uint8Array>): Store {
  const budget = new Budget(), store: Store = { objects: new Map(), refs: [] };
  for (const [rel, data] of files) {
    const ps = rel.split("/").filter((x) => x && x !== ".");
    if (ps.length === 3 && ps[0] === "objects" && ps[1] !== "pack") {
      tick();
      budget.objects += 1;
      if (budget.objects > G.maxObjects) throw new GitReadError("git 객체가 너무 많음");
      const [body] = inflateAt(data, 0, G.maxInflated, budget);
      const nul = body!.indexOf(0);
      const head = lat(body!.subarray(0, nul < 0 ? body!.length : nul));
      const content = nul < 0 ? new Uint8Array(0) : body!.subarray(nul + 1);
      const kind = head.split(" ")[0];
      if (!Object.values(TYPES).includes(kind)) throw new GitReadError("모르는 객체 종류");
      store.objects.set(ps[1] + ps[2], [kind, kind === "blob" && content.length > G.maxBlob ? null : content]);
    }
  }
  for (const [rel, data] of files) if (rel.startsWith("objects/pack/") && rel.endsWith(".pack")) readPack(data, store, budget);
  store.refs = parseRefs(files);
  return store;
}

export type Blob = { sha: string; path: string; commit: string };
export type History = { commits: number; blobs: Blob[]; headBlobs: Set<string>; texts: Map<string, Uint8Array>; truncated: boolean };

function commitLinks(body: Uint8Array): [string | null, string[]] {
  let tree: string | null = null;
  const parents: string[] = [];
  for (const line of lat(body).split("\n")) {
    if (!line) break;
    if (line.startsWith("tree ") && SHA.test(line.slice(5, 45))) tree = line.slice(5, 45);
    else if (line.startsWith("parent ") && SHA.test(line.slice(7, 47))) parents.push(line.slice(7, 47));
  }
  return [tree, parents];
}

function* treeEntries(body: Uint8Array): Generator<[string, string, string]> {
  let i = 0;
  while (i < body.length) {
    const sp = body.indexOf(0x20, i);
    const nul = sp < 0 ? -1 : body.indexOf(0, sp);
    if (sp < 0 || nul < 0 || nul + 21 > body.length) throw new GitReadError("깨진 tree 객체");
    yield [lat(body.subarray(i, sp)), dec.decode(body.subarray(sp + 1, nul)), hex(body.subarray(nul + 1, nul + 21))];
    i = nul + 21;
  }
}

function walk(store: Store): History {
  const get = (s: string) => store.objects.get(s);
  const from: string[] = [];
  for (const s of store.refs) {
    const o = get(s);
    if (!o || (o[0] !== "commit" && o[0] !== "tag")) continue;
    if (o[0] === "tag" && o[1] && o[1].length) { const m = /^object ([0-9a-f]{40})/.exec(lat(o[1].subarray(0, 60))); if (m) from.push(m[1]); }
    else from.push(s);
  }
  if (!from.length) for (const [s, [k]] of store.objects) if (k === "commit") from.push(s);
  const seenCommits = new Set<string>(), seenTrees = new Set<string>(), seenBlobs = new Map<string, Blob>(), headBlobs = new Set<string>();
  const queue = [...new Set(from)];
  let truncated = false, first = true;
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi];
    if (seenCommits.has(c)) continue;
    if (seenCommits.size >= G.maxCommits) { truncated = true; break; }
    seenCommits.add(c);
    tick();
    const o = get(c);
    if (!o || o[0] !== "commit" || !o[1]) continue;
    const [tree, parents] = commitLinks(o[1]);
    queue.push(...parents);
    if (tree === null) continue;
    const stack: [string, string][] = [[tree, ""]];
    while (stack.length) {
      const [t, prefix] = stack.pop()!;
      if (!first && seenTrees.has(t)) continue;
      seenTrees.add(t);
      const to = get(t);
      if (!to || to[0] !== "tree" || !to[1]) continue;
      for (const [mode, name, sha] of treeEntries(to[1])) {
        const path = prefix + name;
        if (mode === "40000") stack.push([sha, path + "/"]);
        else if (mode === "100644" || mode === "100755") {
          if (first) headBlobs.add(sha);
          if (!seenBlobs.has(sha)) seenBlobs.set(sha, { sha, path, commit: c.slice(0, 7) });
        }
      }
    }
    first = false;
  }
  const texts = new Map<string, Uint8Array>();
  for (const sha of seenBlobs.keys()) {
    const o = get(sha);
    if (o && o[0] === "blob" && o[1] && !o[1].subarray(0, 8000).includes(0)) texts.set(sha, o[1]);
  }
  return { commits: seenCommits.size, blobs: [...seenBlobs.values()], headBlobs, texts, truncated };
}

/** `.git` 안 상대 경로 → 내용 (wanted로 거른 것) → 기록. 못 읽으면 GitReadError. */
export function readHistory(files: Map<string, Uint8Array>, until = Infinity): History {
  deadline = until;
  try {
    return walk(load(files));
  } catch (e) {
    if (e instanceof GitReadError) throw e;
    throw new GitReadError("git 기록을 읽지 못함");
  }
}

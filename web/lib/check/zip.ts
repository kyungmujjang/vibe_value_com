// zip·폴더 = 프로젝트 전체 입력 (2026-11-29). 사용자 브라우저 안에서만 풀고, 서버로 보내지 않는다.
// scanner/code_input.py from_zip과 같은 규칙: 크기·개수 상한, ../·절대 경로 거절, 심볼릭 링크·암호 걸린 파일·node_modules·바이너리 건너뜀,
// 압축 폭탄 = 머리글 크기를 믿지 않고 파일마다 상한+1바이트까지만 풂, 맨 위 폴더 하나는 벗김.
// .git/은 객체·refs 파일만 따로 모아 4번(git 기록)에 넘김 (2026-12-01, code_input._zip_git_files와 같음 — 설정·훅은 안 읽음).
import R from "./rules.gen.json" with { type: "json" };
import { CodeInputError, normalize, skipPath, type CodeFile, type GitInput } from "./quick.ts";
import { wanted } from "./git.ts";

const Z = R.zip, MAX_FILE = R.input.maxFileBytes;
const CP437 = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ";
const cp437 = (b: Uint8Array) => Array.from(b, (c) => (c < 128 ? String.fromCharCode(c) : CP437[c - 128])).join("");

export type Entry = { name: string; isDir: boolean; size: number; symlink: boolean; encrypted: boolean; read: (limit: number) => Promise<Uint8Array> };

const pparts = (n: string) => n.split("/").filter((x) => x && x !== ".");

async function inflateRaw(data: Uint8Array, limit: number): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  w.write(data as unknown as BufferSource).catch(() => undefined);
  w.close().catch(() => undefined);
  const r = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await r.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (total >= limit) { await r.cancel().catch(() => undefined); break; }
  }
  const out = new Uint8Array(Math.min(total, limit));
  let o = 0;
  for (const c of chunks) { const n = Math.min(c.length, out.length - o); out.set(c.subarray(0, n), o); o += n; if (o >= out.length) break; }
  return out;
}

/** zip 목록(중앙 디렉터리)을 읽음. 내용은 필요할 때 read(limit)으로 상한까지만. */
export function listZip(buf: Uint8Array): Entry[] {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new CodeInputError("zip 파일이 아님");
  const count = v.getUint16(eocd + 10, true), cdOff = v.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOff === 0xffffffff) throw new CodeInputError("zip 파일이 아님");
  const out: Entry[] = [];
  let p = cdOff;
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || v.getUint32(p, true) !== 0x02014b50) throw new CodeInputError("zip 파일이 아님");
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true), elen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
    const ext = v.getUint32(p + 38, true), local = v.getUint32(p + 42, true);
    const raw = buf.subarray(p + 46, p + 46 + nlen);
    let name = flags & 0x800 ? new TextDecoder().decode(raw) : cp437(raw);
    const nul = name.indexOf("\u0000");
    if (nul >= 0) name = name.slice(0, nul);
    const mode = ext >>> 16;
    out.push({
      name, isDir: name.endsWith("/"), size: usize, symlink: (mode & 0o170000) === 0o120000, encrypted: (flags & 1) === 1,
      read: async (limit) => {
        if (v.getUint32(local, true) !== 0x04034b50) throw new CodeInputError("zip을 읽지 못함");
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const data = buf.subarray(start, start + csize);
        if (method === 0) return data.subarray(0, limit);
        if (method === 8) {
          try { return await inflateRaw(data, limit); } catch { throw new CodeInputError("zip을 읽지 못함"); }
        }
        throw new CodeInputError("지원하지 않는 압축 방식 (보통 zip으로 다시 묶어 주세요)");
      },
    });
    p += 46 + nlen + elen + clen;
  }
  return out;
}

export type Project = { files: CodeFile[]; git: GitInput };

async function gitFiles(files: Entry[], top: string): Promise<GitInput> {
  const members = files.map((e) => [e, e.name.replace(/\\/g, "/").slice(top.length)] as const).filter(([, p]) => p.startsWith(".git/"));
  if (!members.length) return null;
  const out = new Map<string, Uint8Array>();
  let total = 0;
  for (const [e, p] of members) {
    const rel = p.slice(5);
    if (!wanted(rel) || e.symlink || e.encrypted) continue;
    const raw = await e.read(R.git.maxFile + 1);
    total += raw.length;
    if (raw.length > R.git.maxFile || total > R.git.maxTotal) return { error: "git 기록이 너무 큼" };
    out.set(rel, raw);
  }
  return { files: out };
}

/** 목록 → 점검 입력 (zip·폴더 공용). */
export async function fromEntries(entries: Entry[]): Promise<Project> {
  if (entries.length > Z.maxEntries) throw new CodeInputError(`zip 안 항목이 너무 많음 (${entries.length}개)`);
  for (const e of entries) {
    const ps = pparts(e.name.replace(/\\/g, "/"));
    if (e.name.startsWith("/") || e.name.startsWith("\\") || ps.includes("..") || (ps.length && ps[0].includes(":")))
      throw new CodeInputError(`잘못된 경로가 든 zip: ${e.name}`);
  }
  const files = entries.filter((e) => !e.isDir);
  const tops = new Set(files.map((e) => pparts(e.name)[0]).filter(Boolean));
  const top = tops.size === 1 && files.every((e) => pparts(e.name).length > 1) ? [...tops][0] + "/" : "";
  const git = await gitFiles(files, top);
  const out: CodeFile[] = [];
  let total = 0;
  const dec = new TextDecoder();
  for (const e of files) {
    const path = e.name.replace(/\\/g, "/").slice(top.length);
    if (path.startsWith(".git/")) continue;
    if (e.symlink || e.encrypted || skipPath(path) || e.size > MAX_FILE) continue;
    const raw = await e.read(MAX_FILE + 1);
    if (raw.length > MAX_FILE || raw.includes(0)) continue;
    total += raw.length;
    if (total > Z.maxTextBytes) throw new CodeInputError("zip 안 글자 파일 합계가 너무 큼");
    out.push({ path, text: normalize(path, dec.decode(raw)) });
    if (out.length > Z.maxFiles) throw new CodeInputError(`글자 파일이 너무 많음 (> ${Z.maxFiles}개)`);
  }
  return { files: out, git };
}

export async function fromZip(buf: Uint8Array): Promise<Project> {
  if (buf.length > Z.maxZipBytes) throw new CodeInputError(`zip이 너무 큼 (${Math.floor(buf.length / 1e6)}MB > ${Z.maxZipBytes / 1e6}MB)`);
  return fromEntries(listZip(buf));
}

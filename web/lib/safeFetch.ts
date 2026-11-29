// 남의 사이트에 요청할 때 쓰는 안전한 받기 (2026-11-29, 링크 확인·소유 인증 공용). 서버 전용.
// - **주소 확인과 실제 연결을 한 번에**: 연결할 때 쓰는 DNS 풀이(lookup)에서 사설·내부망 주소를 거절한다.
//   (먼저 확인하고 나중에 fetch하면 그 사이에 주소를 바꿔치기하는 DNS 재바인딩을 못 막음 — 지난 판의 한계)
// - 넘김은 따라가지 않음(부르는 쪽이 한 번씩 다시 부름), 본문은 maxBytes까지만, 요청마다 timeoutMs.
// - 개발 환경(이 클라우드처럼 바깥 연결이 프록시를 거쳐야 하는 곳)에서만 fetch로 대신함. 배포본(Vercel)은 항상 직접 연결.
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { privateIp } from "./linkShape.ts";

export type SafeResponse = { status: number; headers: Record<string, string>; body: string };
export class BlockedAddress extends Error {}

export const guardedLookup = (allowPrivate = false): LookupFunction => (hostname, options, cb) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err, "", 4);
    const list = addrs as { address: string; family: number }[];
    if (!list.length || (!allowPrivate && list.some((a) => privateIp(a.address)))) return cb(new BlockedAddress("내부망 주소는 안 됨"), "", 4);
    if ((options as { all?: boolean }).all) return (cb as unknown as (e: null, a: typeof list) => void)(null, list);
    cb(null, list[0].address, list[0].family);
  });
};

function viaProxyDev(): boolean {
  return process.env.NODE_ENV !== "production" && Boolean(process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.VERCEL && !process.env.VIBEL_DIRECT;
}

export async function safeGet(url: string, opts: { maxBytes?: number; timeoutMs?: number; allowPrivate?: boolean } = {}): Promise<SafeResponse> {
  const maxBytes = opts.maxBytes ?? 0, timeoutMs = opts.timeoutMs ?? 5000;
  const u = new URL(url);
  if (u.protocol !== "https:" && !(opts.allowPrivate && u.protocol === "http:")) throw new BlockedAddress("https 주소만");
  if (viaProxyDev() && !opts.allowPrivate) {
    // 개발용: 프록시를 거치니 연결 단계 검사를 못 씀 → 먼저 풀어서 확인 (배포본은 위 연결 단계 검사)
    const addrs = await new Promise<{ address: string }[]>((ok, no) => dnsLookup(u.hostname, { all: true }, (e, a) => (e ? no(e) : ok(a as { address: string }[]))));
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new BlockedAddress("내부망 주소는 안 됨");
    const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), cache: "no-store", headers: { "User-Agent": UA } });
    const headers: Record<string, string> = {};
    r.headers.forEach((v, k) => { headers[k] = v; });
    const body = maxBytes ? new TextDecoder().decode((await r.arrayBuffer()).slice(0, maxBytes)) : (r.body?.cancel().catch(() => undefined), "");
    return { status: r.status, headers, body };
  }
  const mod = u.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = mod.request(u, { method: "GET", lookup: guardedLookup(opts.allowPrivate), timeout: timeoutMs, headers: { "User-Agent": UA, Accept: "text/html,*/*" } }, (res) => {
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers[k] = Array.isArray(v) ? v.join(", ") : String(v);
      if (!maxBytes) { res.destroy(); return resolve({ status: res.statusCode ?? 0, headers, body: "" }); }
      const chunks: Buffer[] = [];
      let n = 0;
      res.on("data", (c: Buffer) => { chunks.push(c); n += c.length; if (n >= maxBytes) res.destroy(); });
      const done = () => resolve({ status: res.statusCode ?? 0, headers, body: Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8") });
      res.on("end", done); res.on("close", done);
    });
    req.on("timeout", () => req.destroy(new Error("시간 초과")));
    req.on("error", reject);
    req.end();
  });
}
const UA = "Mozilla/5.0 (compatible; VIBEL-check)";

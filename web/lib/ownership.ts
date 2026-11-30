// 프로젝트 주인 인증 (2026-11-29, 2026-11-30 점검 등급은 글에서 뺌 — 사용자 결정). 서버 전용.
// 방법: 첫 화면에 <meta name="vibel-verify" content="인증 글자"> 또는 https://주소/.well-known/vibel-verify.txt 에 인증 글자.
// - 서버가 직접 그 사이트를 열어 찾음 (lib/safeFetch.ts: 내부망 막기·https만·본문 상한). 넘김은 같은 사이트(www 포함) 안에서 3번까지.
// - 찾으면 글에 "주인 인증" 표시만 붙음 (score_cards 한 줄을 표시용으로 씀: verified·target_host, grades는 빈 목록).
// - "확인"을 다시 누를 때 글자가 없으면 표시를 내림 (주소가 남에게 넘어간 경우).
import "server-only";
import { randomBytes } from "node:crypto";
import { hasToken, sameSite } from "./ownershipShape.ts";
import { safeGet } from "./safeFetch.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const H = (prefer = "return=representation") => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json", Prefer: prefer });
const rest = (method: string, path: string, body?: unknown, prefer?: string) =>
  fetch(`${URL_}/rest/v1/${path}`, { method, headers: H(prefer), body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });


/** 앱 글 글쓴이·주소 있음 확인 → (주소, 호스트). 아니면 null. */
async function ownApp(postId: number, ownerId: string): Promise<{ url: string; host: string } | null> {
  const r = await rest("GET", `posts?select=id,app:apps!inner(url)&id=eq.${postId}&author_id=eq.${ownerId}&head=eq.${encodeURIComponent("앱")}`);
  const row = r.ok ? ((await r.json()) as { app: { url: string | null } }[])[0] : undefined;
  if (!row?.app.url) return null;
  return { url: row.app.url, host: new URL(row.app.url).hostname.toLowerCase() };
}

/** 인증 글자 받기 (없거나 주소가 바뀌었으면 새로). */
export async function startClaim(postId: number, ownerId: string): Promise<{ token: string; host: string } | null> {
  const app = await ownApp(postId, ownerId);
  if (!app) return null;
  const cur = await rest("GET", `ownership?select=token,host&post_id=eq.${postId}`);
  const row = cur.ok ? ((await cur.json()) as { token: string; host: string }[])[0] : undefined;
  if (row && row.host === app.host) return { token: row.token, host: app.host };
  const token = "vibel-" + randomBytes(12).toString("hex");
  const w = await rest("POST", "ownership?on_conflict=post_id", { post_id: postId, owner_id: ownerId, host: app.host, token, verified_at: null },
    "resolution=merge-duplicates,return=minimal");
  return w.ok ? { token, host: app.host } : null;
}


async function get(url: string, host: string, maxBytes: number): Promise<string | null> {
  let u = new URL(url);
  for (let i = 0; i < 4; i++) {
    if (!sameSite(u.hostname.toLowerCase(), host)) return null;
    let r;
    try { r = await safeGet(u.toString(), { maxBytes, timeoutMs: 6000 }); } catch { return null; }
    if (r.status >= 300 && r.status < 400 && r.headers.location) { u = new URL(r.headers.location, u); continue; }
    return r.status === 200 ? r.body : null;
  }
  return null;
}

export async function tokenPresent(host: string, token: string): Promise<boolean> {
  const file = await get(`https://${host}/.well-known/vibel-verify.txt`, host, 1024);
  if (file && file.trim().split(/\s+/).includes(token)) return true;
  const html = await get(`https://${host}/`, host, 512_000);
  return Boolean(html && hasToken(html, token));
}

export type VerifyResult = { status: "no-app" | "no-claim" | "not-found" | "save-failed" | "ok" };

/** 글의 "주인 인증" 표시를 내림 (인증 글자가 사라진 경우). */
async function hideCard(postId: number): Promise<void> {
  const p = await rest("GET", `posts?select=score_card_id&id=eq.${postId}`);
  const cardId = p.ok ? ((await p.json()) as { score_card_id: string | null }[])[0]?.score_card_id : null;
  if (cardId) await rest("PATCH", `score_cards?id=eq.${cardId}`, { verified: false }, "return=minimal");
}

/** 인증 확인 → 글에 "주인 인증" 표시. 점검·등급 없음. */
export async function verifyOwner(postId: number, ownerId: string): Promise<VerifyResult> {
  const app = await ownApp(postId, ownerId);
  if (!app) return { status: "no-app" };
  const cur = await rest("GET", `ownership?select=token,host&post_id=eq.${postId}&owner_id=eq.${ownerId}`);
  const claim = cur.ok ? ((await cur.json()) as { token: string; host: string }[])[0] : undefined;
  if (!claim || claim.host !== app.host) return { status: "no-claim" };
  if (!(await tokenPresent(app.host, claim.token))) { await hideCard(postId); return { status: "not-found" }; }
  await rest("PATCH", `ownership?post_id=eq.${postId}`, { verified_at: new Date().toISOString() }, "return=minimal");
  const p = await rest("GET", `posts?select=score_card_id&id=eq.${postId}`);
  const cardId = p.ok ? ((await p.json()) as { score_card_id: string | null }[])[0]?.score_card_id : null;
  if (cardId) {
    const w = await rest("PATCH", `score_cards?id=eq.${cardId}`, { grades: [], prev_grades: null, verified: true, target_host: app.host }, "return=minimal");
    return { status: w.ok ? "ok" : "save-failed" };
  }
  const c = await rest("POST", "score_cards", { owner_id: ownerId, target_host: app.host, verified: true, scope: "", grades: [] });
  const id = c.ok ? ((await c.json()) as { id: string }[])[0]?.id : undefined;
  if (!id) return { status: "save-failed" };
  const l = await rest("PATCH", `posts?id=eq.${postId}&author_id=eq.${ownerId}`, { score_card_id: id }, "return=minimal");
  return { status: l.ok ? "ok" : "save-failed" };
}

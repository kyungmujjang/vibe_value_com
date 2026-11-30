// 같은 배포 주소 점검 결과 10분 재사용 — DB판 (2026-11-29, 서버마다 따로 기억하던 한계를 없앰).
// 결과는 경보 이름·등급뿐(키 위치 같은 세부 없음). 10분 지난 줄은 쓸 때마다 지움. 실패하면 그냥 새로 점검(재사용은 덤).
import "server-only";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
export const CACHE_MS = 10 * 60_000;
const H = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" });

/** 주소 → 같은 페이지면 같은 열쇠 (대소문자·끝 / 차이 무시). */
export function cacheKey(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return `${u.protocol}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, "")}${u.search}`.slice(0, 500);
  } catch { return url.slice(0, 500); }
}

export async function getCached(url: string): Promise<unknown | null> {
  if (!URL_ || !SECRET) return null;
  try {
    const since = new Date(Date.now() - CACHE_MS).toISOString();
    const r = await fetch(`${URL_}/rest/v1/score_cache?select=result&key=eq.${encodeURIComponent(cacheKey(url))}&at=gte.${encodeURIComponent(since)}&limit=1`,
      { headers: H(), cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (!r.ok) return null;
    const rows = (await r.json()) as { result: unknown }[];
    return rows[0]?.result ?? null;
  } catch { return null; }
}

export async function putCached(url: string, result: unknown): Promise<void> {
  if (!URL_ || !SECRET) return;
  try {
    await fetch(`${URL_}/rest/v1/score_cache?on_conflict=key`, {
      method: "POST", headers: { ...H(), Prefer: "resolution=merge-duplicates,return=minimal" }, cache: "no-store",
      body: JSON.stringify({ key: cacheKey(url), result, at: new Date().toISOString() }),
    });
    const old = new Date(Date.now() - CACHE_MS).toISOString();
    await fetch(`${URL_}/rest/v1/score_cache?at=lt.${encodeURIComponent(old)}`, { method: "DELETE", headers: H(), cache: "no-store" });
  } catch { /* 재사용은 덤 */ }
}

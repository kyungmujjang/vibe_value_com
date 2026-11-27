// 남용 막기: 사람 확인(Cloudflare Turnstile) + 한 서버 안 빠른 연속 요청 제한.
// 서버가 여러 개(서버리스)면 메모리 제한은 서버마다 따로라서, 댓글은 DB 기준 제한(db.recentCommentCount)도 같이 쓴다.
import "server-only";

const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY || "";

/** 사람 확인. 실제 서비스(production)에서 키가 없으면 막는다 (설정 빠뜨린 채 열리지 않게). */
export async function verifyHuman(token: unknown, ip: string): Promise<boolean> {
  if (!TURNSTILE_SECRET) return process.env.NODE_ENV !== "production";
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const form = new URLSearchParams({ secret: TURNSTILE_SECRET, response: token });
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form, cache: "no-store" });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

const hits = new Map<string, number[]>();

/** key마다 windowMs 안에 limit번까지. */
export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 50_000) hits.clear(); // 메모리 상한
  return true;
}

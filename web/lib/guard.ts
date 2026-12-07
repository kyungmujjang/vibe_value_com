// 남용 막기: 사람 확인(Cloudflare Turnstile) + 한 서버 안 빠른 연속 요청 제한.
// 서버가 여러 개(서버리스)면 메모리 제한은 서버마다 따로라서, 댓글은 DB 기준 제한(db.recentCommentCount)도 같이 쓴다.
import "server-only";

const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY || "";

/** 사람 확인. 실제 서비스(production)에서 키가 없으면 막는다 (설정 빠뜨린 채 열리지 않게). */
export async function verifyHuman(token: unknown, ip: string): Promise<boolean> {
  // 실패 이유는 Vercel 로그에 코드만 남김 (토큰·키 값·IP는 안 남김). 예: invalid-input-secret = 비밀 키 틀림
  if (!TURNSTILE_SECRET) {
    if (process.env.NODE_ENV === "production") console.error("turnstile: TURNSTILE_SECRET_KEY 없음");
    return process.env.NODE_ENV !== "production";
  }
  if (typeof token !== "string" || !token || token.length > 2048) {
    console.error("turnstile: 토큰 없음");
    return false;
  }
  const form = new URLSearchParams({ secret: TURNSTILE_SECRET, response: token });
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form, cache: "no-store" });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: unknown };
    if (data.success === true) return true;
    const codes = Array.isArray(data["error-codes"]) ? data["error-codes"].filter((c) => typeof c === "string" && /^[a-z-]{1,40}$/.test(c)) : [];
    console.error(`turnstile: 실패 ${codes.join(",") || "이유 없음"} (secret ${TURNSTILE_SECRET.length}자)`);
    return false;
  } catch {
    console.error("turnstile: Cloudflare 요청 실패");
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

/** 저장이 실패한 요청은 셈에서 뺌 (2026-12-07 사용자: 등록 실패 뒤 다시 올리려면 1분 기다려야 했음). allow로 센 마지막 한 번을 되돌림. */
export function refund(key: string): void {
  const list = hits.get(key);
  if (list?.length) list.pop();
}

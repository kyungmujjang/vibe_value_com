// 성적표 첫 화면 사진 (2026-12-01). 성적표와 따로 불러 등급은 먼저 보이고 사진은 나중에 채워짐. 같은 사이트 요청만, IP당 하루 50번.
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, hashIp } from "@/lib/comment";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { shootFirstScreen } from "@/lib/screenshot";
import { sameOrigin } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 30;

const SALT = process.env.IP_HASH_SALT || "";
const PROD = process.env.NODE_ENV === "production";
const DAILY = Number(process.env.FREE_DAILY_LIMIT || 50);
const fail = (status: number) => new NextResponse(null, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403);
  if (!SALT && PROD) return fail(503);
  const raw = await req.text();
  if (raw.length > 2_100) return fail(413);
  let url = "";
  try { url = String((JSON.parse(raw) as { url?: unknown }).url || "").trim(); } catch { return fail(400); }
  if (!/^https:\/\//i.test(url) || url.length > 2000) return fail(400);
  const ipHash = hashIp(clientIp((n) => req.headers.get(n)) || "unknown", SALT || "dev-salt");
  if (!allow(`shot:${ipHash}`, 2, 10_000)) return fail(429);
  const ok = await bumpLimit(`shot:${ipHash}`, DAILY);
  if (ok === false) return fail(429);
  if (ok === null && PROD) return fail(503);
  const shot = await shootFirstScreen(url);
  if (!shot) return fail(422);
  const headers: Record<string, string> = { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" };
  if (shot.width !== null) headers["X-Doc-Width"] = String(shot.width); // 휴대폰 화면 폭 (성적표 23번)
  return new NextResponse(new Uint8Array(shot.img), { headers });
}

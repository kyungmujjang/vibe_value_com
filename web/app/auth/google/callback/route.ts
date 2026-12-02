// 구글에서 돌아옴 (직접 받기, lib/googleOauth.ts): state 확인 → 코드를 구글 신원 토큰으로 → Supabase 세션. 실패하면 /login?error=1.
import { NextResponse, type NextRequest } from "next/server";
import { googleIdToken, idTokenLogin } from "@/lib/auth";
import { finishLogin } from "@/lib/authFinish";
import { GOOGLE_CALLBACK, stateMatches } from "@/lib/googleOauth";
import { COOKIE } from "@/lib/session";

export async function GET(req: NextRequest) {
  let saved: { s?: unknown; o?: unknown; n?: unknown } = {};
  try {
    saved = JSON.parse(req.cookies.get(COOKIE.google)?.value || "{}");
  } catch {}
  const fail = NextResponse.redirect(new URL("/login?error=1", req.url));
  fail.cookies.delete(COOKIE.google);
  const code = req.nextUrl.searchParams.get("code");
  if (!code || code.length > 512 || !stateMatches(req.nextUrl.searchParams.get("state"), saved.s) || typeof saved.o !== "string") return fail;
  const idToken = await googleIdToken(code, GOOGLE_CALLBACK);
  if (!idToken) return fail;
  const t = await idTokenLogin(idToken, saved.o);
  if (!t) return fail;
  return finishLogin(req.url, t, saved.n, COOKIE.google);
}

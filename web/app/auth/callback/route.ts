// 공급자에서 돌아옴: 코드 → 토큰 (PKCE 확인). 토큰은 httpOnly 쿠키에만.
import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_MAX_AGE, cookieOpts, exchangeCode, hasProfile, userIdOf } from "@/lib/auth";
import { COOKIE, safeNext } from "@/lib/session";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  let saved: { v?: string; n?: string } = {};
  try {
    saved = JSON.parse(req.cookies.get(COOKIE.pkce)?.value || "{}");
  } catch {}
  const fail = NextResponse.redirect(new URL("/login?error=1", req.url));
  fail.cookies.delete(COOKIE.pkce);
  if (!code || !saved.v || code.length > 512) return fail;
  const t = await exchangeCode(code, saved.v);
  if (!t) return fail;
  // 이미 가입한 사람은 바로 돌아갈 곳으로, 가입(닉네임·동의)을 아직 안 마쳤으면 가입 단계로
  const id = await userIdOf(t.access_token);
  const done = id ? await hasProfile(id) : null;
  const next = safeNext(saved.n);
  const res = NextResponse.redirect(new URL(done ? next : `/onboarding?next=${encodeURIComponent(next)}`, req.url));
  res.cookies.delete(COOKIE.pkce);
  res.cookies.set(COOKIE.access, t.access_token, cookieOpts(t.expires_in));
  res.cookies.set(COOKIE.refresh, t.refresh_token, cookieOpts(REFRESH_MAX_AGE));
  return res;
}

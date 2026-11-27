// 공급자에서 돌아옴: 코드 → 토큰 (PKCE 확인). 토큰은 httpOnly 쿠키에만.
import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_MAX_AGE, cookieOpts, exchangeCode } from "@/lib/auth";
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
  const res = NextResponse.redirect(new URL(`/onboarding?next=${encodeURIComponent(safeNext(saved.n))}`, req.url));
  res.cookies.delete(COOKIE.pkce);
  res.cookies.set(COOKIE.access, t.access_token, cookieOpts(t.expires_in));
  res.cookies.set(COOKIE.refresh, t.refresh_token, cookieOpts(REFRESH_MAX_AGE));
  return res;
}

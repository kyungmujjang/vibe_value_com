// 로그인 시작: PKCE 만들고 Supabase → 공급자(GitHub·카카오·구글)로 보냄
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, cookieOpts } from "@/lib/auth";
import { COOKIE, SCOPES, enabledProviders, isProvider, makePkce, safeNext } from "@/lib/session";

export async function GET(req: NextRequest) {
  const provider = req.nextUrl.searchParams.get("provider");
  if (!isProvider(provider) || !enabledProviders().includes(provider)) return NextResponse.redirect(new URL("/login", req.url));
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const { verifier, challenge } = makePkce();
  const callback = new URL("/auth/callback", req.url).toString();
  const res = NextResponse.redirect(authorizeUrl(provider, callback, challenge, SCOPES[provider]));
  res.cookies.set(COOKIE.pkce, JSON.stringify({ v: verifier, n: next }), cookieOpts(600));
  return res;
}

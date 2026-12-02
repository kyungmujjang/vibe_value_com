// 로그인 시작: PKCE 만들고 Supabase → 공급자(GitHub·카카오·구글)로 보냄.
// 구글은 키가 있고 대표 주소면 우리 주소로 직접 받음 (lib/googleOauth.ts, 동의 화면에 vibellonia.com).
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, cookieOpts } from "@/lib/auth";
import { googleAuthorizeUrl, googleDirect, makeGoogleState } from "@/lib/googleOauth";
import { COOKIE, SCOPES, enabledProviders, isProvider, makePkce, safeNext } from "@/lib/session";

export async function GET(req: NextRequest) {
  const provider = req.nextUrl.searchParams.get("provider");
  if (!isProvider(provider) || !enabledProviders().includes(provider)) return NextResponse.redirect(new URL("/login", req.url));
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  if (provider === "google" && googleDirect(req.headers.get("host"), { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET })) {
    const g = makeGoogleState();
    const res = NextResponse.redirect(googleAuthorizeUrl(process.env.GOOGLE_CLIENT_ID!, g.state, g.nonceHash));
    res.cookies.set(COOKIE.google, JSON.stringify({ s: g.state, o: g.nonce, n: next }), cookieOpts(600));
    return res;
  }
  const { verifier, challenge } = makePkce();
  const callback = new URL("/auth/callback", req.url).toString();
  // ask=email: 카카오에서 이메일 제공을 거절했던 계정에 이메일 항목만 다시 물음 (2026-12-02, 가입에 이메일 필수)
  const scopes = provider === "kakao" && req.nextUrl.searchParams.get("ask") === "email" ? "account_email" : SCOPES[provider];
  const res = NextResponse.redirect(authorizeUrl(provider, callback, challenge, scopes));
  res.cookies.set(COOKIE.pkce, JSON.stringify({ v: verifier, n: next }), cookieOpts(600));
  return res;
}

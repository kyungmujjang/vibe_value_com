// 로그인 수단 연결 시작 (2026-12-01): 로그인한 사람만, 같은 사이트 폼(POST)만. 공급자 → /auth/callback → /me.
import { NextResponse, type NextRequest } from "next/server";
import { cookieOpts, linkUrl } from "@/lib/auth";
import { COOKIE, SCOPES, enabledProviders, isProvider, makePkce, sameOrigin } from "@/lib/session";

export async function POST(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/me${q}`, req.url), 303);
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return new NextResponse(null, { status: 403 });
  const access = req.cookies.get(COOKIE.access)?.value;
  if (!access) return NextResponse.redirect(new URL("/login?next=/me", req.url), 303);
  const provider = (await req.formData().catch(() => null))?.get("provider");
  if (!isProvider(provider) || !enabledProviders().includes(provider)) return back("");
  const { verifier, challenge } = makePkce();
  const url = await linkUrl(access, provider, new URL("/auth/callback", req.url).toString(), challenge, SCOPES[provider]);
  if (!url) return back("?link=fail");
  const res = NextResponse.redirect(url, 303);
  res.cookies.set(COOKIE.pkce, JSON.stringify({ v: verifier, n: "/me?link=ok" }), cookieOpts(600));
  return res;
}

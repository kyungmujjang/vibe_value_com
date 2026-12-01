// 요청마다: 로그인 토큰이 곧 만료되면 refresh 토큰으로 새로 받아 쿠키를 바꿈 (서버 화면은 쿠키를 못 쓰므로 여기서).
import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_MAX_AGE, cookieOpts, refreshTokens } from "@/lib/auth";
import { COOKIE, isLoginPath, isPasswordPath, isWritePath, loginEnabled, needsRefresh, passwordLoginEnabled, writeEnabled } from "@/lib/session";

export async function proxy(req: NextRequest) {
  if (!loginEnabled()) {
    const res = isLoginPath(req.nextUrl.pathname) ? new NextResponse("Not Found", { status: 404 }) : NextResponse.next();
    if (req.cookies.has(COOKIE.access) || req.cookies.has(COOKIE.refresh)) {
      res.cookies.delete(COOKIE.access);
      res.cookies.delete(COOKIE.refresh);
    }
    return res;
  }
  if (!writeEnabled() && isWritePath(req.nextUrl.pathname)) return new NextResponse("Not Found", { status: 404 });
  if (!passwordLoginEnabled() && isPasswordPath(req.nextUrl.pathname)) return new NextResponse("Not Found", { status: 404 }); // 이메일 로그인 스위치 (2026-12-01)
  const refresh = req.cookies.get(COOKIE.refresh)?.value;
  const access = req.cookies.get(COOKIE.access)?.value;
  if (!refresh || !needsRefresh(access)) return NextResponse.next();
  const t = await refreshTokens(refresh);
  if (!t) {
    const res = NextResponse.next();
    res.cookies.delete(COOKIE.access);
    res.cookies.delete(COOKIE.refresh);
    return res;
  }
  req.cookies.set(COOKIE.access, t.access_token); // 이번 요청의 화면도 새 토큰으로
  req.cookies.set(COOKIE.refresh, t.refresh_token);
  const res = NextResponse.next({ request: { headers: req.headers } });
  res.cookies.set(COOKIE.access, t.access_token, cookieOpts(t.expires_in));
  res.cookies.set(COOKIE.refresh, t.refresh_token, cookieOpts(REFRESH_MAX_AGE));
  return res;
}

export const config = { matcher: ["/((?!_next/|favicon.ico|api/score).*)"] };

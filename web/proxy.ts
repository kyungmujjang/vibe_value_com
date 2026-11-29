// 요청마다: 로그인 토큰이 곧 만료되면 refresh 토큰으로 새로 받아 쿠키를 바꿈 (서버 화면은 쿠키를 못 쓰므로 여기서).
import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_MAX_AGE, cookieOpts, dropUnfinishedSignup, refreshTokens } from "@/lib/auth";
import { COOKIE, isLoginPath, isWritePath, loginEnabled, needsRefresh, staysInSignup, writeEnabled } from "@/lib/session";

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
  // 가입 중에 다른 화면으로 이동 = 가입 처음으로 (로그인 기록 지우고 쿠키 삭제). 링크 미리 받기(prefetch)는 이동이 아니므로 제외
  const prefetch = req.headers.get("next-router-prefetch") || /prefetch/i.test(req.headers.get("purpose") || req.headers.get("sec-purpose") || "");
  if (req.cookies.has(COOKIE.onboarding) && !staysInSignup(req.nextUrl.pathname) && !prefetch) {
    const access = req.cookies.get(COOKIE.access)?.value;
    if (access) await dropUnfinishedSignup(access);
    for (const c of [COOKIE.access, COOKIE.refresh, COOKIE.onboarding]) req.cookies.delete(c);
    const res = NextResponse.next({ request: { headers: req.headers } });
    for (const c of [COOKIE.access, COOKIE.refresh, COOKIE.onboarding]) res.cookies.delete(c);
    return res;
  }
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

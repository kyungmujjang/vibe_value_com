// 로그인 마무리 (공급자 콜백 두 곳 공용: /auth/callback, /auth/google/callback). 서버 전용.
// 이미 가입한 사람은 돌아갈 곳으로, 가입(닉네임·동의)을 아직 안 마쳤으면 가입 단계로. 토큰은 httpOnly 쿠키에만.
import "server-only";
import { NextResponse } from "next/server";
import { REFRESH_MAX_AGE, cookieOpts, hasProfile, userIdOf, type Tokens } from "./auth";
import { COOKIE, safeNext } from "./session";

export async function finishLogin(base: string, t: Tokens, nextRaw: unknown, clear: string): Promise<NextResponse> {
  const id = await userIdOf(t.access_token);
  const done = id ? await hasProfile(id) : null;
  const next = safeNext(nextRaw);
  const res = NextResponse.redirect(new URL(done ? next : `/onboarding?next=${encodeURIComponent(next)}`, base));
  res.cookies.delete(clear);
  res.cookies.set(COOKIE.access, t.access_token, cookieOpts(t.expires_in));
  res.cookies.set(COOKIE.refresh, t.refresh_token, cookieOpts(REFRESH_MAX_AGE));
  return res;
}

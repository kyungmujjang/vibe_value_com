// 이메일·비밀번호 로그인 (2026-12-01). 토큰은 httpOnly 쿠키에만. 틀린 이메일·비밀번호는 같은 문구(가입 여부를 알려 주지 않음).
import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_MAX_AGE, cookieOpts, hasProfile, passwordLogin, userIdOf } from "@/lib/auth";
import { begin, captchaOf, fail } from "@/lib/emailAuth";
import { COOKIE, checkEmail, safeNext } from "@/lib/session";

export async function POST(req: NextRequest) {
  const b = await begin(req, "login");
  if (b instanceof NextResponse) return b;
  const email = checkEmail(b.email);
  if (!email || typeof b.password !== "string" || !b.password || b.password.length > 200) return fail(400, "이메일·비밀번호 확인");
  const t = await passwordLogin(email, b.password, captchaOf(b));
  if (t === "wrong") return fail(400, "이메일 또는 비밀번호가 맞지 않음");
  if (t === "unconfirmed") return fail(403, "unconfirmed");
  if (t === "captcha") return fail(400, "사람 확인 다시");
  if (t === "limit") return fail(429, "잠시 뒤 다시");
  if (t === "error") return fail(503, "실패");
  const id = await userIdOf(t.access_token);
  const done = id ? await hasProfile(id) : null;
  const next = safeNext(b.next);
  const res = NextResponse.json({ ok: true, next: done ? next : `/onboarding?next=${encodeURIComponent(next)}` });
  res.cookies.set(COOKIE.access, t.access_token, cookieOpts(t.expires_in));
  res.cookies.set(COOKIE.refresh, t.refresh_token, cookieOpts(REFRESH_MAX_AGE));
  return res;
}

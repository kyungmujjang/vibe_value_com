// 공급자·재설정 메일·연결에서 돌아옴: 코드 → 토큰 (PKCE 확인). 토큰은 httpOnly 쿠키에만.
import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode } from "@/lib/auth";
import { finishLogin } from "@/lib/authFinish";
import { COOKIE } from "@/lib/session";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  let saved: { v?: string; n?: string } = {};
  try {
    saved = JSON.parse(req.cookies.get(COOKIE.pkce)?.value || "{}");
  } catch {}
  // 실패하면 시작한 곳으로: 연결(/me) → /me?link=fail, 비밀번호 재설정(/reset) → /forgot?expired=1 (다른 브라우저에서 열었거나 만료), 로그인 → /login?error=1
  const from = typeof saved.n === "string" ? saved.n : "";
  const failTo = from.startsWith("/me") ? "/me?link=fail" : from === "/reset" ? "/forgot?expired=1" : "/login?error=1";
  const fail = NextResponse.redirect(new URL(failTo, req.url));
  fail.cookies.delete(COOKIE.pkce);
  if (!code || !saved.v || code.length > 512) return fail;
  const t = await exchangeCode(code, saved.v);
  if (!t) return fail;
  return finishLogin(req.url, t, saved.n, COOKIE.pkce);
}

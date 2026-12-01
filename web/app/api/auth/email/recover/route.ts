// 비밀번호 재설정 메일 (2026-12-01). PKCE 검증값은 이 브라우저 쿠키에만 → 메일 링크도 같은 브라우저에서 열어야 함.
// 링크 → /auth/callback(코드 교환, 로그인) → /reset(새 비밀번호). 있는 이메일인지 알려 주지 않음.
import { NextResponse, type NextRequest } from "next/server";
import { cookieOpts, recoverPassword } from "@/lib/auth";
import { begin, captchaOf, countMail, fail, reply } from "@/lib/emailAuth";
import { COOKIE, checkEmail, makePkce } from "@/lib/session";

export async function POST(req: NextRequest) {
  const b = await begin(req, "recover");
  if (b instanceof NextResponse) return b;
  const email = checkEmail(b.email);
  if (!email) return fail(400, "이메일 형식 확인");
  const { verifier, challenge } = makePkce();
  const r = await recoverPassword(email, captchaOf(b), req.nextUrl.origin, challenge);
  if (r === "ok") await countMail();
  const res = reply(r);
  if (res.ok) res.cookies.set(COOKIE.pkce, JSON.stringify({ v: verifier, n: "/reset" }), cookieOpts(3600)); // 메일 링크 유효 시간(기본 1시간)
  return res;
}

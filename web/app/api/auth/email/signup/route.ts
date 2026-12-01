// 이메일 가입 (2026-12-01): 인증 메일 발송까지. 닉네임·동의는 인증 뒤 로그인하면 /onboarding에서.
import { NextResponse, type NextRequest } from "next/server";
import { emailSignup } from "@/lib/auth";
import { begin, captchaOf, countMail, fail, reply } from "@/lib/emailAuth";
import { checkEmail, makePkce, passwordProblem } from "@/lib/session";

export async function POST(req: NextRequest) {
  const b = await begin(req, "signup");
  if (b instanceof NextResponse) return b;
  const email = checkEmail(b.email);
  if (!email) return fail(400, "이메일 형식 확인");
  const bad = passwordProblem(b.password, email);
  if (bad) return fail(400, bad);
  // 챌린지는 링크를 PKCE 꼴(?code=)로 받으려고만 씀 — 돌아온 코드는 쓰지 않음(인증만 되면 됨)
  const r = await emailSignup(email, b.password as string, captchaOf(b), req.nextUrl.origin, makePkce().challenge);
  if (r === "ok") await countMail();
  return reply(r);
}

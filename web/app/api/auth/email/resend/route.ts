// 인증 메일 다시 받기 (2026-12-01). 있는 이메일인지 알려 주지 않음.
import { NextResponse, type NextRequest } from "next/server";
import { resendSignup } from "@/lib/auth";
import { begin, captchaOf, countMail, fail, reply } from "@/lib/emailAuth";
import { checkEmail } from "@/lib/session";

export async function POST(req: NextRequest) {
  const b = await begin(req, "resend");
  if (b instanceof NextResponse) return b;
  const email = checkEmail(b.email);
  if (!email) return fail(400, "이메일 형식 확인");
  const r = await resendSignup(email, captchaOf(b), req.nextUrl.origin);
  if (r === "ok") await countMail();
  return reply(r);
}

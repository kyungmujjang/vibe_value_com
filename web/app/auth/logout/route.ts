import { NextResponse, type NextRequest } from "next/server";
import { dropUnfinishedSignup, signOut } from "@/lib/auth";
import { COOKIE, sameOrigin } from "@/lib/session";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return new NextResponse(null, { status: 403 });
  const access = req.cookies.get(COOKIE.access)?.value;
  if (access && req.cookies.has(COOKIE.onboarding)) await dropUnfinishedSignup(access); // 가입 중 로그아웃 = 가입 취소
  if (access) await signOut(access);
  const res = NextResponse.redirect(new URL("/", req.url), 303);
  res.cookies.delete(COOKIE.access);
  res.cookies.delete(COOKIE.refresh);
  res.cookies.delete(COOKIE.onboarding);
  return res;
}

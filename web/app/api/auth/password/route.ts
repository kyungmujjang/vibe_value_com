// 새 비밀번호 (2026-12-01): 재설정 메일로 로그인한 뒤, 또는 로그인한 이메일 회원이 바꿀 때. 로그인한 본인만.
import { NextResponse, type NextRequest } from "next/server";
import { updatePassword } from "@/lib/auth";
import { fail } from "@/lib/emailAuth";
import { COOKIE, passwordLoginEnabled, passwordProblem, sameOrigin } from "@/lib/session";
import { readJson } from "@/lib/visitor";

export async function POST(req: NextRequest) {
  if (!passwordLoginEnabled()) return fail(404, "없음");
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const access = req.cookies.get(COOKIE.access)?.value;
  if (!access) return fail(401, "로그인 필요");
  const b = await readJson(req);
  const bad = passwordProblem(b?.password);
  if (bad) return fail(400, bad);
  const r = await updatePassword(access, b!.password as string);
  if (r === "same") return fail(400, "지금 비밀번호와 같음");
  if (r === "weak") return fail(400, "더 어려운 비밀번호 필요");
  return r === "ok" ? NextResponse.json({ ok: true }) : fail(503, "실패");
}

// 로그인 수단 연결 해제 (2026-12-01). 남는 수단이 하나도 없으면 안 됨(계정이 잠김).
import { NextResponse, type NextRequest } from "next/server";
import { listIdentities, unlinkIdentity } from "@/lib/auth";
import { fail } from "@/lib/emailAuth";
import { COOKIE, sameOrigin } from "@/lib/session";
import { readJson } from "@/lib/visitor";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const access = req.cookies.get(COOKIE.access)?.value;
  if (!access) return fail(401, "로그인 필요");
  const b = await readJson(req);
  const id = typeof b?.identityId === "string" ? b.identityId : "";
  const ids = await listIdentities(access);
  if (!ids) return fail(503, "실패");
  if (!ids.some((i) => i.identity_id === id)) return fail(404, "없음");
  if (ids.length < 2) return fail(400, "마지막 로그인 수단");
  return (await unlinkIdentity(access, id)) ? NextResponse.json({ ok: true }) : fail(503, "실패");
}

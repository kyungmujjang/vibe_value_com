// 운영자 숨김·되살리기·완전 삭제(숨긴 것만) (2026-12-01). 운영자(ADMIN_NICKNAMES)만, 같은 사이트 요청만.
import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { purgeHidden, setHidden } from "@/lib/moderation";
import { isAdmin, sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const me = await currentUser();
  if (!me || !isAdmin(me.nickname)) return fail(404, "없음");
  let d: { target?: unknown; id?: unknown; hide?: unknown; purge?: unknown };
  try { d = JSON.parse((await req.text()).slice(0, 500)); } catch { return fail(400, "잘못된 요청"); }
  const target = d.target === "post" || d.target === "comment" ? d.target : null;
  const id = Number(d.id);
  if (!target || !Number.isSafeInteger(id) || id <= 0) return fail(400, "잘못된 요청");
  if (d.purge === true) {
    try { return (await purgeHidden(target, id)) ? NextResponse.json({ ok: true }) : fail(409, "숨긴 것만 삭제"); }
    catch { return fail(503, "실패"); }
  }
  if (typeof d.hide !== "boolean") return fail(400, "잘못된 요청");
  try { return (await setHidden(target, id, d.hide)) ? NextResponse.json({ ok: true }) : fail(409, "이미 그 상태"); }
  catch { return fail(503, "실패"); }
}

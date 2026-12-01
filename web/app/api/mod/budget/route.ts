// LLM 월 예산 바꾸기 (운영자만, 2026-12-01). 0이면 LLM 끔.
import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { BUDGET_MAX, setBudget } from "@/lib/moderation";
import { isAdmin, sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const me = await currentUser();
  if (!me || !isAdmin(me.nickname)) return fail(404, "없음");
  let d: { usd?: unknown };
  try { d = JSON.parse((await req.text()).slice(0, 200)); } catch { return fail(400, "잘못된 요청"); }
  const usd = Number(d.usd);
  if (!Number.isFinite(usd) || usd < 0 || usd > BUDGET_MAX) return fail(400, `0~${BUDGET_MAX}달러`);
  return (await setBudget(usd, me.nickname!)) ? NextResponse.json({ ok: true }) : fail(503, "저장 실패");
}

// 운영자: 회원 이용 정지·해제 (2026-12-02). 운영자만, 같은 사이트 요청만. 운영자(ADMIN_NICKNAMES)는 정지 못 함.
import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { banGuestByComment, banUser, liftBan } from "@/lib/ban";
import { isBanPeriod, isBanReason } from "@/lib/banText";
import { isAdmin, sameOrigin } from "@/lib/session";
import { readJson } from "@/lib/visitor";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";

async function nicknameOf(id: string): Promise<string | null> {
  const r = await fetch(`${URL_}/rest/v1/profiles?select=nickname&id=eq.${id}`, { headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` }, cache: "no-store" }).catch(() => null);
  return r?.ok ? (((await r.json()) as { nickname: string }[])[0]?.nickname ?? null) : null;
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const me = await currentUser();
  if (!me || !isAdmin(me.nickname)) return fail(404, "없음");
  const b = await readJson(req);
  if (!b) return fail(400, "잘못된 요청");
  if (b.liftId !== undefined) { // 해제
    const id = Number(b.liftId);
    if (!Number.isSafeInteger(id) || id <= 0) return fail(400, "잘못된 요청");
    return (await liftBan(id)) ? NextResponse.json({ ok: true }) : fail(409, "이미 풀림");
  }
  if (b.commentId !== undefined) { // 손님 정지: 댓글 번호 → 그 댓글의 IP 해시 (2026-12-02)
    const cid = Number(b.commentId);
    if (!Number.isSafeInteger(cid) || cid <= 0 || !isBanPeriod(b.period) || !isBanReason(b.reason)) return fail(400, "잘못된 요청");
    if (b.period === "forever") return fail(400, "손님은 최대 30일"); // IP 해시가 끝없이 남지 않게 (2026-12-02, 처리방침 2번)
    return (await banGuestByComment(cid, b.period, b.reason, me.nickname ?? "")) ? NextResponse.json({ ok: true }) : fail(409, "손님 댓글 아님");
  }
  const userId = typeof b.userId === "string" ? b.userId : "";
  if (!/^[0-9a-f-]{36}$/.test(userId) || !isBanPeriod(b.period) || !isBanReason(b.reason)) return fail(400, "잘못된 요청");
  if (userId === me.id) return fail(400, "나는 정지 못 함");
  const nick = await nicknameOf(userId);
  if (!nick) return fail(404, "없는 회원");
  if (isAdmin(nick)) return fail(400, "운영자는 정지 못 함");
  return (await banUser(userId, b.period, b.reason, me.nickname ?? "")) ? NextResponse.json({ ok: true }) : fail(503, "실패");
}

// 조회수 (2026-12-02 사용자: 회원이든 손님이든 글을 열면 올라가게). 글 화면이 열린 뒤 브라우저가 한 번 부름(미리 불러오기·검색 로봇은 안 셈).
// 같은 사람(IP 해시)이 같은 글을 새로고침으로 부풀리지 않게 30분에 한 번 (이 서버 안 기억만 — 서버가 여럿이면 조금 더 셀 수 있음).
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, hashIp } from "@/lib/comment";
import { allow } from "@/lib/guard";
import { sameOrigin } from "@/lib/session";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const SALT = process.env.IP_HASH_SALT || "dev-salt";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return new NextResponse(null, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return new NextResponse(null, { status: 404 });
  const who = hashIp(clientIp((n) => req.headers.get(n)) || "unknown", SALT);
  if (!allow(`view:${who}:${id}`, 1, 30 * 60_000)) return new NextResponse(null, { status: 204 });
  if (!allow(`views:${who}`, 120, 60 * 60_000)) return new NextResponse(null, { status: 204 }); // 한 사람이 한 시간에 글 120개 넘게 세지 않음
  if (URL_ && SECRET) {
    await fetch(`${URL_}/rest/v1/rpc/bump_view`, {
      method: "POST", headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_post: id }), cache: "no-store",
    }).catch(() => null);
  }
  return new NextResponse(null, { status: 204 });
}

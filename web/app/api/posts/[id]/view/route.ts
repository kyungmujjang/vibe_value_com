// 조회수 (2026-12-02 사용자: 회원이든 손님이든 글을 열면 올라가게). 글 화면이 열린 뒤 브라우저가 한 번 부름(미리 불러오기·검색 로봇은 안 셈).
// 새로고침도 셈, 다만 같은 사람(IP 해시)·같은 글은 3초에 한 번 (2026-12-02 사용자). 스크립트로 마구 부르는 것만 한 사람(IP 해시) 한 시간 50번까지 (이 서버 안 기억만, 저장 안 함).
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
  if (!allow(`view:${who}:${id}`, 1, 3_000)) return new NextResponse(null, { status: 204 }); // 같은 사람·같은 글 3초에 한 번 (2026-12-02 사용자)
  if (!allow(`views:${who}`, 50, 60 * 60_000)) return new NextResponse(null, { status: 204 }); // 스크립트 폭주만 막음
  if (URL_ && SECRET) {
    await fetch(`${URL_}/rest/v1/rpc/bump_view`, {
      method: "POST", headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_post: id }), cache: "no-store",
    }).catch(() => null);
  }
  return new NextResponse(null, { status: 204 });
}

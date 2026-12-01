// 추천·비추: 글마다 한 사람(IP 해시) 한 번. 셈은 DB 함수 cast_vote 하나에서 (중복·없는 글 처리 포함).
import { NextResponse, type NextRequest } from "next/server";
import { banBlock, banBlockIp } from "@/lib/ban";
import { currentUser } from "@/lib/auth";
import { castVote } from "@/lib/db";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { readJson, visitor } from "@/lib/visitor";

const PROD = process.env.NODE_ENV === "production";
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const v = visitor(req);
  if ("error" in v) return fail(v.status, v.error);
  { const me = await currentUser(); const blocked = me?.nickname ? await banBlock(me.id) : await banBlockIp(v.ipHash); if (blocked) return blocked; } // 정지된 회원(계정)·손님(IP 해시)은 추천·신고도 막음 (2026-12-02)
  const data = await readJson(req);
  if (!data) return fail(400, "잘못된 요청");
  const postId = Number(data.postId);
  const kind = data.kind === 1 ? 1 : null; // 비추(오이)는 2026-11-30에 뺌 — 추천만
  if (!Number.isSafeInteger(postId) || postId <= 0 || !kind) return fail(400, "잘못된 요청");

  if (!allow(`vt:${v.ipHash}`, 10, 60_000)) return fail(429, "잠시 뒤 다시");
  const ok = await bumpLimit(`vt:${v.ipHash}`, 100);
  if (ok === false) return fail(429, "오늘 추천 너무 많음");
  if (ok === null && PROD) return fail(503, "잠시 뒤 다시");
  try {
    const r = await castVote(postId, `ip:${v.ipHash}`, kind);
    if (r === "nopost") return fail(404, "없는 글");
    if (r === "dup") return fail(409, "잠시 뒤 다시"); // 같은 사람이 동시에 두 번 누른 경우
    return NextResponse.json({ ok: true, state: r });
  } catch {
    return fail(503, "실패");
  }
}

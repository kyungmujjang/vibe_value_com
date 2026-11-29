// 글쓰기 (회원만). 같은 사이트 요청만, 닉네임 있어야, 1분에 1개·하루 30개.
import { NextResponse, type NextRequest } from "next/server";
import { currentUser, insertPost, recentPostCount } from "@/lib/auth";
import { allow } from "@/lib/guard";
import { validatePost } from "@/lib/post";
import { isAdmin, sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const raw = await req.text();
  if (raw.length > 40_000) return fail(413, "너무 김");
  const me = await currentUser();
  if (!me) return fail(401, "로그인 필요");
  if (!me.nickname) return fail(403, "닉네임 먼저");
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw); } catch { return fail(400, "잘못된 요청"); }
  const v = validatePost(data, { admin: isAdmin(me.nickname) });
  if (!v.ok) return fail(400, v.error);
  if (!allow(`p:${me.id}`, 1, 60_000)) return fail(429, "1분에 1개");
  try {
    if ((await recentPostCount(me.id, new Date(Date.now() - 86_400_000).toISOString())) >= 30) return fail(429, "하루 30개까지");
    const id = await insertPost({ authorId: me.id, ...v.value });
    if (!id) return fail(503, "저장 실패");
    return NextResponse.json({ id });
  } catch {
    return fail(503, "저장 실패");
  }
}

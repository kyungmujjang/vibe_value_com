// 본인 글 수정 (2026-11-29). 같은 사이트 요청만, 글쓴이만, 앱 글은 아직 안 됨. 1분에 5번.
import { NextResponse, type NextRequest } from "next/server";
import { currentUser, updatePost } from "@/lib/auth";
import { allow } from "@/lib/guard";
import { validatePost } from "@/lib/post";
import { isAdmin, sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return fail(404, "글 없음");
  const raw = await req.text();
  if (raw.length > 40_000) return fail(413, "너무 김");
  const me = await currentUser();
  if (!me?.nickname) return fail(401, "로그인 필요");
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw); } catch { return fail(400, "잘못된 요청"); }
  const v = validatePost(data, { admin: isAdmin(me.nickname) });
  if (!v.ok) return fail(400, v.error);
  if (!allow(`pe:${me.id}`, 5, 60_000)) return fail(429, "잠시 뒤 다시");
  try {
    // 글쓴이·앱 글 아님·안 지운 글 조건을 DB 수정 조건에 같이 넣어, 남의 글이면 한 줄도 안 바뀜
    return (await updatePost(id, me.id, v.value)) ? NextResponse.json({ id }) : fail(403, "수정할 수 없는 글");
  } catch {
    return fail(503, "저장 실패");
  }
}

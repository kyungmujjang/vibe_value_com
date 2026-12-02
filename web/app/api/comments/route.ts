// 비회원 댓글 쓰기. 순서: 크기 → 형식 → 사람 확인 → 연속 작성 제한(메모리 + DB) → 저장.
// 요청 본문은 로그에 남기지 않는다. 오류 응답에 입력값을 되돌려 보내지 않는다.
import { NextResponse, type NextRequest } from "next/server";
import { banBlock, banBlockIp } from "@/lib/ban";
import { currentUser } from "@/lib/auth";
import { clientIp, hashIp, hashPassword, validateAnonComment, validateMemberBody } from "@/lib/comment";
import { getPost, insertAnonComment, insertMemberComment, recentCommentCount, replyParent } from "@/lib/db";
import { bumpLimit } from "@/lib/limit";
import { allow, verifyHuman } from "@/lib/guard";
import { sameOrigin } from "@/lib/session";

const MAX_REQUEST = 4_000;
const SALT = process.env.IP_HASH_SALT || "";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청"); // 우리 화면에서 온 요청만
  if (!SALT && process.env.NODE_ENV === "production") return fail(503, "서버 설정 없음");
  const raw = await req.text();
  if (raw.length > MAX_REQUEST) return fail(413, "너무 김");
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    return fail(400, "잘못된 요청");
  }
  const postId = Number(data.postId);
  if (!Number.isSafeInteger(postId) || postId <= 0) return fail(400, "잘못된 글");
  // 답글 (2026-12-02): 원래 댓글 번호 (없으면 그냥 댓글)
  const rawParent = data.parentId == null ? null : Number(data.parentId);
  if (rawParent !== null && (!Number.isSafeInteger(rawParent) || rawParent <= 0)) return fail(400, "잘못된 댓글");
  const parent = async (): Promise<number | null | "gone"> => (rawParent === null ? null : (await replyParent(rawParent, postId)) ?? "gone");

  // 회원(닉네임까지 정함): 본문만, 사람 확인 없이 회원 id로 횟수 제한 (2026-11-30)
  const me = await currentUser();
  if (me?.nickname) {
  { const blocked = await banBlock(me?.id); if (blocked) return blocked; } // 이용 정지 (2026-12-02)
    const m = validateMemberBody(data.body);
    if (!m.ok) return fail(400, m.error);
    if (!allow(`cm:${me.id}`, 1, 10_000)) return fail(429, "잠시 뒤 다시");
    const day = await bumpLimit(`cm:${me.id}`, 200);
    if (day === false) return fail(429, "오늘 댓글 너무 많음");
    try {
      if (!(await getPost(postId))) return fail(404, "없는 글");
      const parentId = await parent();
      if (parentId === "gone") return fail(404, "없는 댓글");
      await insertMemberComment({ postId, authorId: me.id, body: m.value, parentId });
    } catch {
      return fail(503, "등록 실패");
    }
    return NextResponse.json({ ok: true });
  }

  const v = validateAnonComment(data);
  if (!v.ok) return fail(400, v.error);

  const ip = clientIp((n) => req.headers.get(n));
  const ipHash = hashIp(ip || "unknown", SALT || "dev-salt");
  { const blocked = await banBlockIp(ipHash); if (blocked) return blocked; } // 손님 이용 정지 (IP 해시, 2026-12-02)
  if (!allow(`c:${ipHash}`, 1, 15_000)) return fail(429, "잠시 뒤 다시 (15초)");
  if (!(await verifyHuman(data.captcha, ip))) return fail(403, "사람 확인 실패");

  try {
    if (!(await getPost(postId))) return fail(404, "없는 글"); // 지운 글에는 안 달림
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    if ((await recentCommentCount(ipHash, since)) >= 10) return fail(429, "댓글 너무 많음 (10분에 10개)");
    const parentId = await parent();
    if (parentId === "gone") return fail(404, "없는 댓글");
    await insertAnonComment({
      postId, nick: v.value.nick,  pwHash: hashPassword(v.value.password), ipHash, body: v.value.body, parentId,
    });
  } catch {
    return fail(503, "등록 실패");
  }
  return NextResponse.json({ ok: true });
}

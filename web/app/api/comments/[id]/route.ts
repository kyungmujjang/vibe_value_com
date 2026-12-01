// 비회원 댓글 수정(PATCH {password, body})·삭제(DELETE {password}).
// 순서: 같은 사이트 → 크기 → 형식 → 시도 횟수 제한(메모리 1분 5번 + DB 하루 20번) → 댓글 확인 → 비밀번호 비교 → 처리.
// 비밀번호 맞히기를 막으려고 틀린 경우도 횟수에 셈. 요청 본문은 로그에 안 남김.
import { NextResponse, type NextRequest } from "next/server";
import { banBlock, banBlockIp } from "@/lib/ban";
import { currentUser } from "@/lib/auth";
import { checkPassword, clientIp, hashIp, validateEditBody, validateMemberBody, verifyPassword } from "@/lib/comment";
import { deleteComment, getCommentAuth, updateCommentBody } from "@/lib/db";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { sameOrigin } from "@/lib/session";

const MAX_REQUEST = 4_000;
const SALT = process.env.IP_HASH_SALT || "";
const PROD = process.env.NODE_ENV === "production";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

async function handle(req: NextRequest, params: Promise<{ id: string }>, mode: "edit" | "delete") {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  if (!SALT && PROD) return fail(503, "서버 설정 없음");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return fail(400, "잘못된 댓글");
  const raw = await req.text();
  if (raw.length > MAX_REQUEST) return fail(413, "너무 김");
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    return fail(400, "잘못된 요청");
  }

  // 회원 본인 댓글 (2026-11-30): 로그인으로 확인, 비밀번호 없음. 링크 허용(회원).
  const me = await currentUser();
  if (me?.nickname && data.password === undefined) {
    if (mode === "edit") { const blocked = await banBlock(me.id); if (blocked) return blocked; } // 정지 중엔 수정만 막음, 삭제는 됨 (2026-12-02)
    let mbody = "";
    if (mode === "edit") {
      const m = validateMemberBody(data.body);
      if (!m.ok) return fail(400, m.error);
      mbody = m.value;
    }
    if (!allow(`cme:${me.id}`, 10, 60_000)) return fail(429, "잠시 뒤 다시");
    try {
      const c = await getCommentAuth(id);
      if (!c) return fail(404, "없는 댓글");
      if (c.author_id !== me.id) return fail(403, "내 댓글 아님");
      if (mode === "edit") await updateCommentBody(id, mbody);
      else await deleteComment(id, c.post_id);
    } catch {
      return fail(503, mode === "edit" ? "수정 실패" : "삭제 실패");
    }
    return NextResponse.json({ ok: true });
  }

  const pw = checkPassword(data.password);
  if (!pw) return fail(400, "비밀번호 4자 이상");
  let body = "";
  if (mode === "edit") {
    const v = validateEditBody(data.body);
    if (!v.ok) return fail(400, v.error);
    body = v.value;
  }

  const ipHash = hashIp(clientIp((n) => req.headers.get(n)) || "unknown", SALT || "dev-salt");
  if (mode === "edit") { const blocked = await banBlockIp(ipHash); if (blocked) return blocked; } // 정지된 손님은 수정만 막음, 삭제는 됨
  if (!allow(`pw:${ipHash}`, 5, 60_000)) return fail(429, "잠시 뒤 다시 (1분)");
  const ok = await bumpLimit(`pw:${ipHash}`, 20);
  if (ok === false) return fail(429, "오늘 시도 너무 많음");
  if (ok === null && PROD) return fail(503, "잠시 뒤 다시");

  try {
    const c = await getCommentAuth(id);
    if (!c) return fail(404, "없는 댓글");
    if (c.author_id || !c.anon_pw_hash) return fail(403, "회원 댓글은 로그인 후");
    if (!verifyPassword(pw, c.anon_pw_hash)) return fail(403, "비밀번호 틀림");
    if (mode === "edit") await updateCommentBody(id, body);
    else await deleteComment(id, c.post_id);
  } catch {
    return fail(503, mode === "edit" ? "수정 실패" : "삭제 실패");
  }
  return NextResponse.json({ ok: true });
}

export function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, ctx.params, "edit");
}

export function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, ctx.params, "delete");
}

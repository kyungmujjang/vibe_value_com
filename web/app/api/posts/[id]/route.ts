// 본인 글 수정·삭제 (2026-11-29). 같은 사이트 요청만, 글쓴이만.
// 수정: 앱 글은 아직 안 됨, 언제든(2026-12-02 사용자, 숨긴 글 빼고). 삭제: 완전 삭제(앱이면 사진도). 1분에 5번.
import { NextResponse, type NextRequest } from "next/server";
import { banBlock } from "@/lib/ban";
import { deleteOwnPost } from "@/lib/postDelete";
import { currentUser, updatePost } from "@/lib/auth";
import { allow } from "@/lib/guard";
import { validatePost, hasRepo } from "@/lib/post";
import { getPost } from "@/lib/db";
import { newLinks } from "@/lib/linkify";
import { parseRepoUrl } from "@/lib/repo";
import { fetchRepo, removeRepo, saveRepo } from "@/lib/repoStore";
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
  { const blocked = await banBlock(me?.id); if (blocked) return blocked; } // 이용 정지 (2026-12-02)
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw); } catch { return fail(400, "잘못된 요청"); }
  const v = validatePost(data, { admin: isAdmin(me.nickname) });
  if (!v.ok) return fail(400, v.error);
  if (!allow(`pe:${me.id}`, 5, 60_000)) return fail(429, "잠시 뒤 다시");
  try {
    // 댓글이 달린 뒤엔 새 링크를 못 넣음 (2026-12-02 사용자: 댓글·추천을 모은 뒤 광고·피싱 링크로 바꿔치기 막기). 있던 링크는 그대로 둬도 됨
    const old = await getPost(id);
    if (old && old.comment_count > 0 && newLinks(old.body, v.value.body).length) return fail(400, "댓글이 달린 글엔 새 링크를 넣을 수 없음");
    // GitHub 저장소 (2026-12-07, Agent Skills 글만): 댓글이 달린 뒤엔 다른 저장소로 못 바꿈(빼는 건 됨, 운영자 예외)
    const repoName = hasRepo(v.value.head) ? parseRepoUrl(data.repo) : null;
    if (repoName === false) return fail(400, "GitHub 저장소 주소만");
    const oldRepo = old?.repo?.full_name ?? null;
    if (repoName && repoName !== oldRepo && old && old.comment_count > 0 && !isAdmin(me.nickname)) return fail(400, "댓글이 달린 글은 저장소를 바꿀 수 없음");
    let repo = null;
    if (repoName && repoName !== oldRepo) {
      const r = await fetchRepo(repoName);
      if (r === "missing") return fail(400, "공개 GitHub 저장소만");
      if (r === "error") return fail(503, "저장 실패");
      repo = r;
    }
    // 글쓴이·앱 글 아님·안 지운 글 조건을 DB 수정 조건에 같이 넣어, 남의 글이면 한 줄도 안 바뀜
    if (!(await updatePost(id, me.id, v.value))) return fail(403, "수정할 수 없는 글");
    if (repo) await saveRepo(id, repo);
    else if (oldRepo && !repoName) await removeRepo(id);
    return NextResponse.json({ id });
  } catch {
    return fail(503, "저장 실패");
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return fail(404, "글 없음");
  const me = await currentUser();
  if (!me?.nickname) return fail(401, "로그인 필요");
  if (!allow(`pd:${me.id}`, 5, 60_000)) return fail(429, "잠시 뒤 다시");
  try {
    return (await deleteOwnPost(id, me.id)) ? NextResponse.json({ ok: true }) : fail(403, "지울 수 없는 글");
  } catch {
    return fail(503, "삭제 실패");
  }
}

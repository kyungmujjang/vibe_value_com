// 글쓰기 (회원만). 같은 사이트 요청만, 닉네임 있어야, 1분에 1개·하루 30개.
// 2026-12-01: 사진 최대 5장 (multipart: head·title·body + images). 사진은 브라우저가 줄여 보내고 서버가 다시 그려 저장. 사진 없으면 JSON도 받음.
import { NextResponse, type NextRequest } from "next/server";
import { banBlock } from "@/lib/ban";
import { APP_LIMITS } from "@/lib/app";
import { POST_IMAGES, savePost } from "@/lib/appStore";
import { currentUser, recentPostCount } from "@/lib/auth";
import { allow, refund } from "@/lib/guard";
import { validatePost, hasRepo } from "@/lib/post";
import { parseRepoUrl } from "@/lib/repo";
import { fetchRepo, saveRepo } from "@/lib/repoStore";
import { isAdmin, sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const len = Number(req.headers.get("content-length") || 0);
  if (len > APP_LIMITS.requestBytes) return fail(413, "사진 용량 초과");
  const me = await currentUser();
  if (!me) return fail(401, "로그인 필요");
  if (!me.nickname) return fail(403, "닉네임 먼저");
  { const blocked = await banBlock(me?.id); if (blocked) return blocked; } // 이용 정지 (2026-12-02)
  let data: Record<string, unknown>;
  const images: Uint8Array[] = [];
  if ((req.headers.get("content-type") || "").startsWith("multipart/form-data")) {
    let form: FormData;
    try { form = await req.formData(); } catch { return fail(400, "잘못된 요청"); }
    data = Object.fromEntries(["head", "title", "body", "noticeBoard", "repo"].map((k) => [k, form.get(k)]));
    const files = form.getAll("images");
    if (files.length > POST_IMAGES) return fail(400, `사진은 ${POST_IMAGES}장까지`);
    for (const f of files) {
      if (typeof f === "string" || f.size === 0) continue;
      if (f.size > APP_LIMITS.fileBytes) return fail(413, "사진 용량 초과");
      images.push(new Uint8Array(await f.arrayBuffer()));
    }
  } else {
    const raw = await req.text();
    if (raw.length > 40_000) return fail(413, "너무 김");
    try { data = JSON.parse(raw); } catch { return fail(400, "잘못된 요청"); }
  }
  const v = validatePost(data, { admin: isAdmin(me.nickname) });
  if (!v.ok) return fail(400, v.error);
  // Agent Skills 글의 GitHub 저장소 (2026-12-07 사용자, 선택): 공개 저장소만
  const repoName = hasRepo(v.value.head) ? parseRepoUrl(data.repo) : null;
  if (repoName === false) return fail(400, "GitHub 저장소 주소만");
  const key = `p:${me.id}`;
  if (!allow(key, 1, 60_000)) return fail(429, "1분에 1개");
  let repo = null;
  if (repoName) {
    const r = await fetchRepo(repoName);
    if (r === "missing") { refund(key); return fail(400, "공개 GitHub 저장소만"); }
    if (r === "error") { refund(key); return fail(503, "저장 실패"); }
    repo = r;
  }
  try {
    if ((await recentPostCount(me.id, new Date(Date.now() - 86_400_000).toISOString())) >= 30) return fail(429, "하루 30개까지");
    const r = await savePost(me.id, v.value, images);
    if ("error" in r) { refund(key); return r.error === "image" ? fail(400, "PNG·JPG·WebP 그림만") : fail(503, "저장 실패"); }
    if (repo) await saveRepo(r.id, repo).catch(() => false); // 실패해도 글은 남김 (수정에서 다시 넣으면 됨)
    return NextResponse.json({ id: r.id });
  } catch {
    refund(key); // 실패한 등록은 1분 한도에 안 셈
    return fail(503, "저장 실패");
  }
}

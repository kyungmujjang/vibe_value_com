// 앱 글 수정 (2026-11-29): 글쓴이만, 언제든(2026-12-02 사용자, 숨긴 글 빼고). 같은 사이트 요청만, 1분 5번.
import { NextResponse, type NextRequest } from "next/server";
import { banBlock } from "@/lib/ban";
import { APP_LIMITS, validateApp } from "@/lib/app";
import { updateApp } from "@/lib/appStore";
import { getPost } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { allow } from "@/lib/guard";
import { checkLink } from "@/lib/linkCheck";
import { isAdmin, sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

async function bytes(v: FormDataEntryValue | null): Promise<Uint8Array | null | false> {
  if (!v || typeof v === "string" || v.size === 0) return null;
  if (v.size > APP_LIMITS.fileBytes) return false;
  return new Uint8Array(await v.arrayBuffer());
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return fail(404, "글 없음");
  const len = Number(req.headers.get("content-length") || 0);
  if (!len || len > APP_LIMITS.requestBytes) return fail(413, "사진 용량 초과");
  const me = await currentUser();
  if (!me?.nickname) return fail(401, "로그인 필요");
  { const blocked = await banBlock(me?.id); if (blocked) return blocked; } // 이용 정지 (2026-12-02)
  if (!allow(`ae:${me.id}`, 5, 60_000)) return fail(429, "잠시 뒤 다시");
  let form: FormData;
  try { form = await req.formData(); } catch { return fail(400, "잘못된 요청"); }
  const v = validateApp(Object.fromEntries(["name", "tagline", "category", "url", "body", "platforms"].map((k) => [k, form.get(k)])));
  if (!v.ok) return fail(400, v.error);
  let keepShots: string[] = [];
  try { const k = JSON.parse(String(form.get("keepShots") || "[]")); if (Array.isArray(k)) keepShots = k.filter((x) => typeof x === "string").slice(0, APP_LIMITS.shots); } catch { /* 없음 */ }
  const icon = await bytes(form.get("icon"));
  const shots: Uint8Array[] = [];
  for (const s of form.getAll("shots").slice(0, APP_LIMITS.shots)) { const b = await bytes(s); if (b === false) return fail(413, "사진 용량 초과"); if (b) shots.push(b); }
  if (icon === false) return fail(413, "아이콘 용량 초과");
  // 댓글이 달린 뒤엔 주소를 새로 넣거나 바꿀 수 없음 (2026-12-02 사용자, 일반 글의 "새 링크 금지"와 같은 뜻). 지우는 건 됨
  // 운영자 본인 글은 예외 (2026-12-07: 맞후임 앱 주소 변경). 주소가 바뀌면 주인 인증은 저절로 풀림(ownerVerified가 호스트 비교)
  try {
    const old = await getPost(id);
    if (old && old.comment_count > 0 && !isAdmin(me.nickname) && v.value.url && v.value.url !== (old.app?.url ?? "")) return fail(400, "댓글이 달린 글은 주소를 바꿀 수 없음");
  } catch { return fail(503, "저장 실패"); }
  if (v.value.url) { const link = await checkLink(v.value.url); if (link.ok === false) return fail(400, link.reason); }
  try {
    const r = await updateApp(id, me.id, v.value, { icon: form.get("keepIcon") === "1", shots: keepShots }, icon, shots);
    if ("id" in r) return NextResponse.json({ id });
    return r.error === "forbidden" ? fail(403, "수정할 수 없는 글") : r.error === "image" ? fail(400, "PNG·JPG·WebP 그림만, 사진은 5장까지") : fail(503, "저장 실패");
  } catch { return fail(503, "저장 실패"); }
}

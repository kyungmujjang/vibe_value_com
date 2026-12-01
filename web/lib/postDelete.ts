// 글 완전 삭제·사진 지우기 (서버 전용, 2026-12-01 appStore에서 나눔): sharp(사진 다시 그리기)를 안 불러오는 쪽.
// 삭제만 하는 함수(글 삭제·운영 화면)에 48MB짜리 sharp가 딸려 가지 않게 (Vercel 무료 Functions Storage).
import "server-only";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const BUCKET = "app-images";
const auth = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });

export async function removeImages(paths: string[]): Promise<void> {
  if (!paths.length) return;
  await fetch(`${URL_}/storage/v1/object/${BUCKET}`, {
    method: "DELETE", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: paths }), cache: "no-store",
  }).catch(() => undefined);
}

export async function rest(method: string, path: string, body?: unknown, prefer = "return=minimal"): Promise<Response> {
  return fetch(`${URL_}/rest/v1/${path}`, {
    method, headers: { ...auth(), "Content-Type": "application/json", Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
  });
}

/** 본인 글 완전 삭제 (2026-11-29, 처리방침 "글이 지워질 때 사진도 함께"). 앱 글이면 사진부터 지움.
 *  글쓴이 조건을 DB 삭제 조건에 같이 넣어, 남의 글이면 한 줄도 안 지워짐. 댓글·추천·앱 정보는 DB가 같이 지움(on delete cascade). */
export async function deleteOwnPost(id: number, authorId: string): Promise<boolean> {
  return deletePostWhere(id, `author_id=eq.${authorId}`);
}

/** 운영자 삭제 (2026-12-02): 숨겼든 안 숨겼든 어느 글이나, 사진·댓글·추천·등급 카드까지. */
export async function purgeAnyPost(id: number): Promise<boolean> {
  return deletePostWhere(id, "id=gt.0");
}

/** 운영자가 숨긴 글 완전 삭제 (2026-12-01): 숨긴(deleted_at 있음) 글만, 사진·댓글·추천·등급 카드까지. */
export async function purgeHiddenPost(id: number): Promise<boolean> {
  return deletePostWhere(id, "deleted_at=not.is.null");
}

async function deletePostWhere(id: number, cond: string): Promise<boolean> {
  if (!URL_ || !SECRET) return false;
  const own = await rest("GET", `posts?select=id,head,score_card_id,images&id=eq.${id}&${cond}`, undefined, "return=representation");
  const rows = own.ok ? ((await own.json()) as { id: number; head: string; score_card_id: string | null; images: string[] | null }[]) : [];
  if (!rows.length) return false;
  if (rows[0].images?.length) await removeImages(rows[0].images); // 일반 글 사진 (2026-12-01)
  if (rows[0].head === "앱") {
    const a = await rest("GET", `apps?select=icon,shots&post_id=eq.${id}`, undefined, "return=representation");
    const app = a.ok ? ((await a.json()) as { icon: string | null; shots: string[] }[])[0] : undefined;
    if (app) await removeImages([...(app.icon ? [app.icon] : []), ...(app.shots || [])]);
  }
  const del = await rest("DELETE", `posts?id=eq.${id}&${cond}`, undefined, "return=representation");
  const ok = del.ok && ((await del.json()) as unknown[]).length === 1;
  // 글에 붙었던 등급 카드도 지움 (score_cards는 공개 읽기라 글이 없어도 호스트·등급이 남으면 안 됨)
  if (ok && rows[0].score_card_id) await rest("DELETE", `score_cards?id=eq.${rows[0].score_card_id}`);
  return ok;
}

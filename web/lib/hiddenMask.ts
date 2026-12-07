// 운영자가 숨긴 글·댓글 가리기 (2026-12-02 사용자): 쓴 사람·운영자만 내용을 보고, 다른 사람은 "운영자가 숨긴 …" 자리 표시만.
// 숨긴 줄은 공개 키로는 아예 안 읽히므로(DB 읽기 규칙) 서버가 secret 키로 읽은 뒤 **여기서만** 가림 → 내용이 화면·응답에 실리지 않게.
export type Viewer = { id?: string | null; admin?: boolean };

export const canSeeHidden = (authorId: string | null | undefined, v: Viewer) => Boolean(v.admin || (authorId && v.id && authorId === v.id));

type HidePost = { deleted_at?: string | null; author_id?: string | null; title: string; body?: string; images?: string[] | null; repo?: unknown };
/** 숨긴 글: hidden=true, 볼 수 없는 사람에겐 제목·본문·사진을 비움. deleted_at·author_id는 응답에서 뺌. */
export function maskPost<T extends HidePost>(p: T, v: Viewer): Omit<T, "deleted_at"> & { hidden: boolean } {
  const { deleted_at, ...rest } = p;
  const hidden = Boolean(deleted_at);
  if (!hidden || canSeeHidden(p.author_id, v)) return { ...rest, hidden };
  return { ...rest, title: "", ...(p.body !== undefined ? { body: "" } : {}), ...(p.images !== undefined ? { images: [] } : {}), ...(p.repo !== undefined ? { repo: null } : {}), hidden };
}

type HideComment = { deleted_at?: string | null; author_id: string | null; body: string };
export function maskComment<T extends HideComment>(c: T, v: Viewer): Omit<T, "deleted_at"> & { hidden: boolean } {
  const { deleted_at, ...rest } = c;
  const hidden = Boolean(deleted_at);
  if (!hidden || canSeeHidden(c.author_id, v)) return { ...rest, hidden };
  return { ...rest, body: "", hidden };
}

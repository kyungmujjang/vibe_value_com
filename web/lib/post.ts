// 글 입력 검사 (순수 함수). [점수] 말머리는 점수 카드와 주인 인증이 필요해 일반 글쓰기에서 못 고름.
export const WRITE_HEADS = ["잡담", "질문", "정보", "자랑"] as const;
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g; // 줄바꿈(\n)은 남김

export function validatePost(input: { head?: unknown; title?: unknown; body?: unknown }):
  { ok: true; value: { head: string; title: string; body: string } } | { ok: false; error: string } {
  const head = typeof input.head === "string" ? input.head : "";
  if (!(WRITE_HEADS as readonly string[]).includes(head)) return { ok: false, error: "말머리 선택" };
  const title = typeof input.title === "string" ? input.title.replace(CONTROL, "").replace(/\s+/g, " ").trim() : "";
  const body = typeof input.body === "string" ? input.body.replace(CONTROL, "").replace(/\r\n/g, "\n").trim() : "";
  if (!title) return { ok: false, error: "제목 없음" };
  if ([...title].length > 80) return { ok: false, error: "제목은 80자까지" };
  if (!body) return { ok: false, error: "내용 없음" };
  if ([...body].length > 10000) return { ok: false, error: "내용은 1만 자까지" };
  return { ok: true, value: { head, title, body } };
}

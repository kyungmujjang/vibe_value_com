// 댓글·답글 차례 (2026-12-02 사용자: 댓글의 댓글, 한 단계). 순수 함수.
// 댓글은 쓴 순서, 답글은 원래 댓글 바로 아래에 쓴 순서.
// 원래 댓글이 지워진 답글은 자리 표시 없이 그대로 두되, 엉뚱한 댓글의 답글처럼 보이지 않게 들여 쓰지 않고 쓴 차례 자리에 (2026-12-02 사용자).
export type Threadable = { id: number; parent_id?: number | null };
export type ThreadItem<T> = { c: T; reply: boolean };

export function thread<T extends Threadable>(rows: T[]): ThreadItem<T>[] {
  const ids = new Set(rows.filter((c) => !c.parent_id).map((c) => c.id));
  const isReply = (c: T) => !!c.parent_id && ids.has(c.parent_id);
  const kids = new Map<number, T[]>();
  for (const c of rows) if (isReply(c)) kids.set(c.parent_id!, [...(kids.get(c.parent_id!) ?? []), c]);
  const out: ThreadItem<T>[] = [];
  for (const c of rows.filter((x) => !isReply(x)).sort((a, b) => a.id - b.id)) {
    out.push({ c, reply: false });
    for (const r of (kids.get(c.id) ?? []).sort((a, b) => a.id - b.id)) out.push({ c: r, reply: true });
  }
  return out;
}

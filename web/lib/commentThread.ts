// 댓글·답글 차례 (2026-12-02 사용자: 댓글의 댓글, 한 단계). 순수 함수.
// 댓글은 쓴 순서, 답글은 원래 댓글 바로 아래에 쓴 순서. 원래 댓글이 지워졌으면 그 자리에 "삭제된 댓글" 자리 (ghost).
export type Threadable = { id: number; parent_id?: number | null };
export type ThreadItem<T> = { c: T; reply: boolean } | { ghost: number };

export function thread<T extends Threadable>(rows: T[]): ThreadItem<T>[] {
  const tops = rows.filter((c) => !c.parent_id);
  const ids = new Set(tops.map((c) => c.id));
  const kids = new Map<number, T[]>();
  for (const c of rows) if (c.parent_id) kids.set(c.parent_id, [...(kids.get(c.parent_id) ?? []), c]);
  // 원래 댓글이 없는 답글 묶음은 그 번호 자리(번호 = 쓴 차례)에 끼움
  const heads: { id: number; c?: T }[] = [...tops.map((c) => ({ id: c.id, c })), ...[...kids.keys()].filter((p) => !ids.has(p)).map((id) => ({ id }))];
  heads.sort((a, b) => a.id - b.id);
  const out: ThreadItem<T>[] = [];
  for (const h of heads) {
    out.push(h.c ? { c: h.c, reply: false } : { ghost: h.id });
    for (const r of (kids.get(h.id) ?? []).sort((a, b) => a.id - b.id)) out.push({ c: r, reply: true });
  }
  return out;
}

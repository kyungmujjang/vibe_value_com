// 글 중간 사진 (2026-12-01 사용자: "글 중간중간에 사진 붙여넣기"). 순수 함수 (화면·서버 공용).
// 본문에는 자리 표시 "[사진 N]"만 들어가고, 사진 경로는 posts.images[N-1]. 글 화면이 그 자리에 사진을 그림.
export const MAX_POST_IMAGES = 5;
export const TOKEN = /\[사진 ?(\d{1,2})\]/g;
export const token = (n: number) => `[사진 ${n}]`;

/** 본문에 나온 사진 번호 (처음 나온 순서, 중복 없음). */
export function usedNumbers(body: string): number[] {
  const out: number[] = [];
  for (const m of body.matchAll(TOKEN)) { const n = Number(m[1]); if (!out.includes(n)) out.push(n); }
  return out;
}

/** 번호 바꾸기: map에 있는 번호만 새 번호로, 없는 번호의 자리 표시는 지움. */
export function renumber(body: string, map: Map<number, number>): string {
  return body.replace(TOKEN, (_, n: string) => { const to = map.get(Number(n)); return to ? token(to) : ""; });
}

/** 보낼 준비: 본문에 실제로 쓴 사진만 나온 순서대로 1..k로 다시 매김. have = 가진 사진 번호들. */
export function compact(body: string, have: number[]): { body: string; order: number[] } {
  const order = usedNumbers(body).filter((n) => have.includes(n)).slice(0, MAX_POST_IMAGES);
  return { body: renumber(body, new Map(order.map((n, i) => [n, i + 1]))), order };
}

export type Piece = { text: string } | { image: number }; // image = 0부터 (images 배열 위치)

/** 글 화면: 본문을 글자·사진 조각으로. 없는 번호의 자리 표시는 글자로 남김. */
export function splitBody(body: string, count: number): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of body.matchAll(TOKEN)) {
    const n = Number(m[1]);
    if (n < 1 || n > count) continue;
    if (m.index! > last) out.push({ text: body.slice(last, m.index) });
    out.push({ image: n - 1 });
    last = m.index! + m[0].length;
  }
  if (last < body.length) out.push({ text: body.slice(last) });
  // 사진 앞뒤의 줄바꿈 한 개는 사진이 대신함 (안 지우면 사진 위아래에 빈 줄이 하나씩 더 생김)
  return out.map((p, i) => {
    if (!("text" in p)) return p;
    let t = p.text;
    if (i > 0 && "image" in out[i - 1]) t = t.replace(/^\r?\n/, "");
    if (i < out.length - 1 && "image" in out[i + 1]) t = t.replace(/\r?\n$/, "");
    return { text: t };
  }).filter((p) => !("text" in p) || p.text);
}

// 글 꾸미기 (2026-12-02 사용자: "한글처럼" 꾸미는 편집기 + 코드 블록). 순수 함수 (화면·서버 공용).
// 저장은 HTML이 아니라 정해진 표시 글자만 — 글 화면은 이 표시를 React 요소로만 그림(스크립트·임의 속성이 들어갈 길 없음).
//   [b]굵게[/b] [i]기울임[/i] [u]밑줄[/u] [big]크게[/big] [c=g|r|b]색[/c] (회색·버건디·파랑만)
//   코드 블록 = 줄 하나에 ``` 로 열고 닫음 (안은 꾸밈 없이 그대로)
//   사진 = [사진 n] (lib/postImages.ts)
//   표시처럼 생긴 글자를 그대로 보이려면 "[" 를 "[[]" 로 (편집기가 알아서 바꿈)
// 옛 글(꾸밈 없음)은 그대로 보임.

export type Mark = "b" | "i" | "u" | "big" | "c-g" | "c-r" | "c-b";
export const COLORS = { g: "#6E6168", r: "#B0244A", b: "#1F5FBF" } as const;
export type ColorKey = keyof typeof COLORS;
export const FENCE = "```";

export type RNode =
  | { t: "text"; v: string }
  | { t: "mark"; m: Mark; kids: RNode[] }
  | { t: "code"; v: string }
  | { t: "img"; n: number }; // n = 1부터 (posts.images[n-1])

const OPEN: Record<string, Mark> = { "[b]": "b", "[i]": "i", "[u]": "u", "[big]": "big", "[c=g]": "c-g", "[c=r]": "c-r", "[c=b]": "c-b" };
const CLOSE: Record<string, Mark | "c"> = { "[/b]": "b", "[/i]": "i", "[/u]": "u", "[/big]": "big", "[/c]": "c" };
const TAG = /\[\[\]|\[(?:\/?(?:b|i|u|big)|c=[grb]|\/c)\]|\[사진 ?(\d{1,2})\]/g;
const MAX_DEPTH = 8;

/** 꾸밈 표시 글자로 읽힐 수 있는 "[" 와 "\[" 앞에 "\" (편집기에서 친 글자를 그대로 보이게). */
export function escapeText(s: string): string {
  return s.replace(/\[(?=\[\]|(?:\/?(?:b|i|u|big)|c=[grb]|\/c)\]|사진 ?\d{1,2}\])/g, "[[]");
}

/** 본문 → 조각. 코드 블록 먼저 나눈 뒤 나머지에서 꾸밈·사진. 짝이 안 맞는 닫기 표시는 글자로, 안 닫힌 것은 끝에서 닫음. */
export function parse(body: string): RNode[] {
  const out: RNode[] = [];
  const lines = body.split("\n");
  let buf: string[] = [];
  const flush = () => { if (buf.length) { out.push(...inline(buf.join("\n"))); buf = []; } };
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === FENCE) {
      const end = lines.findIndex((l, j) => j > i && l.trim() === FENCE);
      if (end > i) {
        // 코드 블록 앞뒤 줄바꿈은 블록이 대신함
        if (buf.length && buf[buf.length - 1] === "") buf.pop();
        flush();
        out.push({ t: "code", v: lines.slice(i + 1, end).join("\n") });
        i = end;
        if (i + 1 < lines.length && lines[i + 1] === "") i++; // 블록 뒤 빈 줄 하나
        continue;
      }
    }
    buf.push(lines[i]);
  }
  flush();
  return trimAroundBlocks(out);
}

function inline(s: string): RNode[] {
  const root: RNode[] = [];
  const stack: { m: Mark; kids: RNode[] }[] = [];
  const top = () => (stack.length ? stack[stack.length - 1].kids : root);
  const text = (v: string) => {
    if (!v) return;
    const k = top();
    const last = k[k.length - 1];
    if (last && last.t === "text") last.v += v; else k.push({ t: "text", v });
  };
  let at = 0;
  for (const m of s.matchAll(TAG)) {
    text(s.slice(at, m.index));
    at = m.index! + m[0].length;
    const tok = m[0];
    if (tok === "[[]") { text("["); continue; }
    if (m[1]) {
      // 사진은 꾸밈 밖으로 (꾸밈 안에서 나와도 맨 바깥 조각으로)
      const n = Number(m[1]);
      if (n >= 1) {
        const saved = stack.map((f) => f.m); // 바깥 → 안
        while (stack.length) pop(stack, root);
        root.push({ t: "img", n });
        for (const m2 of saved) stack.push({ m: m2, kids: [] }); // 사진 뒤에서 같은 꾸밈을 다시 엶
      }
      continue;
    }
    const open = OPEN[tok];
    if (open) {
      if (stack.length >= MAX_DEPTH) { text(tok); continue; }
      stack.push({ m: open, kids: [] });
      continue;
    }
    const close = CLOSE[tok];
    const idx = findOpen(stack, close);
    if (idx < 0) { text(tok); continue; }
    while (stack.length > idx) pop(stack, root);
  }
  text(s.slice(at));
  while (stack.length) pop(stack, root);
  return root;
}

function findOpen(stack: { m: Mark }[], close: Mark | "c"): number {
  for (let i = stack.length - 1; i >= 0; i--) {
    const m = stack[i].m;
    if (close === "c" ? m.startsWith("c-") : m === close) return i;
  }
  return -1;
}

function pop(stack: { m: Mark; kids: RNode[] }[], root: RNode[]) {
  const f = stack.pop()!;
  if (!f.kids.length) return;
  (stack.length ? stack[stack.length - 1].kids : root).push({ t: "mark", m: f.m, kids: f.kids });
}

/** 사진·코드 블록 바로 앞뒤 줄바꿈 한 개는 블록이 대신함 (안 지우면 위아래에 빈 줄이 하나씩 더 생김). */
function trimAroundBlocks(nodes: RNode[]): RNode[] {
  const block = (n?: RNode) => !!n && (n.t === "img" || n.t === "code");
  const edge = (n: RNode, side: "start" | "end"): void => {
    if (n.t === "text") n.v = side === "start" ? n.v.replace(/^\n/, "") : n.v.replace(/\n$/, "");
    else if (n.t === "mark" && n.kids.length) edge(side === "start" ? n.kids[0] : n.kids[n.kids.length - 1], side);
  };
  nodes.forEach((n, i) => {
    if (block(nodes[i - 1])) edge(n, "start");
    if (block(nodes[i + 1])) edge(n, "end");
  });
  return nodes.filter((n) => !(n.t === "text" && !n.v) && !(n.t === "mark" && isEmpty(n)));
}

function isEmpty(n: RNode): boolean {
  if (n.t === "text") return !n.v;
  if (n.t === "mark") return n.kids.every(isEmpty);
  return false;
}

/** 꾸밈 없는 글자 (미리보기·검색 결과 등). 사진 자리는 빼고 코드는 그대로. */
export function plainText(body: string): string {
  const walk = (ns: RNode[]): string => ns.map((n) => (n.t === "text" ? n.v : n.t === "code" ? n.v : n.t === "mark" ? walk(n.kids) : "")).join("");
  return walk(parse(body));
}

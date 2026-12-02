// 글 꾸미기 (2026-12-02 사용자: "한글처럼" 꾸미는 편집기 + 코드 블록). 순수 함수 (화면·서버 공용).
// 저장은 HTML이 아니라 정해진 표시 글자만 — 글 화면은 이 표시를 React 요소로만 그림(스크립트·임의 속성이 들어갈 길 없음).
//   [b]굵게[/b] [i]기울임[/i] [u]밑줄[/u]
//   [s=14]크기[/s] — 8~40pt, 2pt 단위 (2026-12-02 사용자). 옛 [big] = 크게(그대로 읽음)
//   [c=#rrggbb]글자색[/c] · [h=#rrggbb]형광펜[/h] — 아무 색 (2026-12-02 사용자). 옛 [c=g|r|b]도 읽음
//   코드 블록 = 줄 하나에 ``` 로 열고 닫음 (안은 꾸밈 없이 그대로)
//   사진 = [사진 n] (lib/postImages.ts)
//   표시처럼 생긴 글자를 그대로 보이려면 "[" 를 "[[]" 로 (편집기가 알아서 바꿈)
// 옛 글(꾸밈 없음)은 그대로 보임.

/** 꾸밈 하나: "b"·"i"·"u"·"big"·"c:#rrggbb"·"s:14"·"h:#rrggbb". */
export type Mark = string;
export const OLD_COLORS: Record<string, string> = { g: "#6e6168", r: "#b0244a", b: "#1f5fbf" };
export const SIZE_MIN = 8, SIZE_MAX = 40, SIZE_STEP = 2;
export const FENCE = "```";

export type RNode =
  | { t: "text"; v: string }
  | { t: "mark"; m: Mark; kids: RNode[] }
  | { t: "code"; v: string }
  | { t: "img"; n: number }; // n = 1부터 (posts.images[n-1])

const KINDS = new Set(["b", "i", "u", "big", "c", "s", "h"]);
const TAG = /\[\[\]|\[(\/?)(big|b|i|u|c|s|h)(?:=([#0-9a-zA-Z]{1,7}))?\]|\[사진 ?(\d{1,2})\]/g;
const MAX_DEPTH = 10;
const HEX = /^#[0-9a-fA-F]{6}$/;

export const kindOf = (m: Mark) => m.split(":")[0];
export const valueOf = (m: Mark) => m.slice(m.indexOf(":") + 1);
export const sizeOk = (n: number) => Number.isInteger(n) && n >= SIZE_MIN && n <= SIZE_MAX && n % SIZE_STEP === 0;

/** 표시 글자 하나 → 여는 꾸밈 / 닫는 꾸밈 종류 / null(표시 아님). */
function readTag(slash: string, kind: string, val: string | undefined): { open: Mark } | { close: string } | null {
  if (!KINDS.has(kind)) return null;
  if (slash) return val === undefined ? { close: kind } : null;
  if (kind === "b" || kind === "i" || kind === "u" || kind === "big") return val === undefined ? { open: kind } : null;
  if (val === undefined) return null;
  if (kind === "c") {
    if (OLD_COLORS[val]) return { open: `c:${OLD_COLORS[val]}` };
    return HEX.test(val) ? { open: `c:${val.toLowerCase()}` } : null;
  }
  if (kind === "h") return HEX.test(val) ? { open: `h:${val.toLowerCase()}` } : null;
  return /^\d{1,2}$/.test(val) && sizeOk(Number(val)) ? { open: `s:${Number(val)}` } : null;
}

/** 꾸밈 → 표시 글자 (편집기 저장용). */
export const openTag = (m: Mark) => (m.includes(":") ? `[${kindOf(m)}=${valueOf(m)}]` : `[${m}]`);
export const closeTag = (m: Mark) => `[/${kindOf(m)}]`;

/** 표시 글자로 읽힐 "[" 를 "[[]" 로 (편집기에서 친 글자를 그대로 보이게). */
export function escapeText(s: string): string {
  return s.replace(/\[(?=\[\])/g, "[[]").replace(TAG, (tok, slash, kind, val, pic) => {
    if (tok === "[[]") return tok; // 위에서 이미 바꿈 (안전망)
    if (pic !== undefined || readTag(slash, kind, val)) return "[[]" + tok.slice(1);
    return tok;
  });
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
    if (m[4]) {
      // 사진은 꾸밈 밖으로 (꾸밈 안에서 나와도 맨 바깥 조각으로)
      const n = Number(m[4]);
      if (n >= 1) {
        const saved = stack.map((f) => f.m); // 바깥 → 안
        while (stack.length) pop(stack, root);
        root.push({ t: "img", n });
        for (const m2 of saved) stack.push({ m: m2, kids: [] }); // 사진 뒤에서 같은 꾸밈을 다시 엶
      }
      continue;
    }
    const t = readTag(m[1], m[2], m[3]);
    if (!t) { text(tok); continue; }
    if ("open" in t) {
      if (stack.length >= MAX_DEPTH) { text(tok); continue; }
      stack.push({ m: t.open, kids: [] });
      continue;
    }
    const idx = findOpen(stack, t.close);
    if (idx < 0) { text(tok); continue; }
    while (stack.length > idx) pop(stack, root);
  }
  text(s.slice(at));
  while (stack.length) pop(stack, root);
  return root;
}

function findOpen(stack: { m: Mark }[], close: string): number {
  for (let i = stack.length - 1; i >= 0; i--) if (kindOf(stack[i].m) === close) return i;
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

/** 밝기 (0 검정 ~ 1 흰색, WCAG 상대 휘도). 글자색이 너무 밝아 흰 바탕에서 안 보이는지 볼 때. */
export function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

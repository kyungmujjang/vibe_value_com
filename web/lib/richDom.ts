// 글 꾸미기 편집기의 화면 ↔ 저장 글자 바꾸기 (브라우저 전용, components/RichEditor.tsx).
// 편집기 안은 브라우저가 만든 HTML이지만 저장은 lib/richText.ts 표시 글자만: 아는 꾸밈(굵게·기울임·밑줄·크게·정해진 3색)만 남기고 나머지는 버림.
import { COLORS, escapeText, FENCE, parse, type ColorKey, type Mark, type RNode } from "./richText.ts";

export const PIC_ATTR = "data-pic";
const BLOCKS = new Set(["DIV", "P", "LI", "UL", "OL", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6", "SECTION", "ARTICLE", "HEADER", "FOOTER", "TABLE", "TR"]);
const INK = "#23191d";

/** 저장 글자 → 편집기 안 DOM (텍스트는 textContent로만 넣음). pic = 사진 번호 → 그릴 그림 주소. */
export function fillEditor(root: HTMLElement, body: string, pic: (n: number) => string | null) {
  root.textContent = "";
  const add = (parent: Node, nodes: RNode[]) => {
    for (const n of nodes) {
      if (n.t === "text") parent.appendChild(document.createTextNode(n.v));
      else if (n.t === "mark") {
        const el = markEl(n.m);
        add(el, n.kids);
        parent.appendChild(el);
      } else if (n.t === "code") parent.appendChild(codeEl(n.v));
      else parent.appendChild(picEl(n.n, pic(n.n)));
    }
  };
  add(root, parse(body));
}

function markEl(m: Mark): HTMLElement {
  if (m === "b" || m === "i" || m === "u") return document.createElement(m);
  const f = document.createElement("font");
  if (m === "big") f.setAttribute("size", "5");
  else f.setAttribute("color", COLORS[m.slice(2) as ColorKey]);
  return f;
}

export function codeEl(text: string): HTMLElement {
  const pre = document.createElement("pre");
  pre.setAttribute("data-code", "1");
  pre.textContent = text || "\n";
  return pre;
}

export function picEl(n: number, src: string | null): HTMLElement {
  const d = document.createElement("div");
  d.setAttribute(PIC_ATTR, String(n));
  d.setAttribute("contenteditable", "false");
  d.className = "rte-pic";
  if (src) { const img = document.createElement("img"); img.src = src; img.alt = ""; d.appendChild(img); }
  const b = document.createElement("b"); b.textContent = `사진 ${n}`; d.appendChild(b);
  return d;
}

function hex(c: string): string | null {
  const s = c.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  const m = s.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}` : null;
}

/** 요소 하나가 뜻하는 꾸밈 (태그·속성·style 어느 쪽이든). 정해진 색이 아니면 색은 버림. */
function marksOf(el: HTMLElement): Mark[] {
  const out: Mark[] = [];
  const t = el.tagName;
  const st = el.style;
  if (t === "B" || t === "STRONG" || st.fontWeight === "bold" || Number(st.fontWeight) >= 600) out.push("b");
  if (t === "I" || t === "EM" || st.fontStyle === "italic") out.push("i");
  if (t === "U" || /underline/.test(st.textDecoration || st.textDecorationLine || "")) out.push("u");
  const size = t === "FONT" ? el.getAttribute("size") : null;
  if ((size && Number(size) >= 5) || /^(x+-)?large$|^(2[0-9]|[3-9][0-9])px$/.test(st.fontSize)) out.push("big");
  const c = hex((t === "FONT" && el.getAttribute("color")) || st.color || "");
  if (c && c !== INK) {
    const k = (Object.keys(COLORS) as ColorKey[]).find((x) => COLORS[x].toLowerCase() === c);
    if (k) out.push(`c-${k}` as Mark);
  }
  return out;
}

const closeTag = (m: Mark) => (m.startsWith("c-") ? "[/c]" : `[/${m}]`);
const openTag = (m: Mark) => (m.startsWith("c-") ? `[c=${m.slice(2)}]` : `[${m}]`);

/** 편집기 DOM → 저장 글자. */
export function serialize(root: HTMLElement): string {
  let out = "";
  const nl = () => { if (out && !out.endsWith("\n")) out += "\n"; };
  const plain = (n: Node): string => {
    if (n.nodeType === 3) return n.nodeValue || "";
    if ((n as HTMLElement).tagName === "BR") return "\n";
    return Array.from(n.childNodes).map(plain).join("");
  };
  const walk = (n: Node) => {
    if (n.nodeType === 3) { out += escapeText((n.nodeValue || "").replace(/\u200b/g, "")); return; }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const t = el.tagName;
    if (t === "BR") {
      // 블록 끝의 빈 줄 자리 BR은 줄바꿈이 아님 (블록이 이미 줄을 나눔)
      const p = el.parentElement;
      if (p && p !== root && BLOCKS.has(p.tagName) && p.lastChild === el && p.childNodes.length > 1) return;
      out += "\n";
      return;
    }
    if (t === "SCRIPT" || t === "STYLE" || t === "TEMPLATE") return;
    if (el.hasAttribute(PIC_ATTR)) {
      const n2 = Number(el.getAttribute(PIC_ATTR));
      if (n2 >= 1) { nl(); out += `[사진 ${n2}]\n`; }
      return;
    }
    if (t === "PRE") {
      nl();
      out += `${FENCE}\n${plain(el).replace(/\n$/, "")}\n${FENCE}\n`;
      return;
    }
    const block = BLOCKS.has(t);
    if (block) nl();
    const ms = marksOf(el);
    out += ms.map(openTag).join("");
    el.childNodes.forEach(walk);
    out += ms.slice().reverse().map(closeTag).join("");
    if (block && el.childNodes.length === 1 && el.firstChild?.nodeName === "BR") { /* 빈 줄: 위 BR이 "\n"을 냄 */ }
  };
  root.childNodes.forEach(walk);
  return out.replace(/\[(b|i|u|big)\]\[\/\1\]|\[c=[grb]\]\[\/c\]/g, "").replace(/\s+$/, "");
}

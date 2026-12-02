"use client";
// 글 꾸미기 편집기 (2026-12-02 사용자: "한글처럼"): 도구 막대(굵게·기울임·밑줄·크게·글자색·코드 블록)를 누르면 바로 그 모양으로 보임.
// 저장은 lib/richText.ts 표시 글자만 (lib/richDom.ts serialize) — 붙여 넣은 글은 꾸밈 없이 글자만.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { COLORS, type ColorKey } from "@/lib/richText";
import { codeEl, fillEditor, picEl, PIC_ATTR, serialize } from "@/lib/richDom";

export type EditorApi = { insertPics: (p: { n: number; url: string }[]) => void; removePic: (n: number) => void; focus: () => void };

const SWATCH: { key: ColorKey | "k"; hex: string; name: string }[] = [
  { key: "k", hex: "#23191D", name: "검정" },
  { key: "g", hex: COLORS.g, name: "회색" },
  { key: "r", hex: COLORS.r, name: "버건디" },
  { key: "b", hex: COLORS.b, name: "파랑" },
];

type Props = {
  initial: string;
  pic: (n: number) => string | null; // 처음 그릴 때 사진 번호 → 그림 주소
  onChange: (body: string) => void;
  onFiles?: (files: File[]) => void; // 사진 붙여넣기·끌어 놓기 (없으면 사진 안 받음)
  api: { current: EditorApi | null };
  tools?: ReactNode; // 도구 막대 오른쪽 끝 (사진 넣기 단추)
};

export default function RichEditor({ initial, pic, onChange, onFiles, api, tools }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const [on, setOn] = useState({ b: false, i: false, u: false, big: false, code: false });
  const [drag, setDrag] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);

  const emit = () => { if (box.current) onChange(serialize(box.current)); };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    fillEditor(el, initial, pic);
    try { document.execCommand("styleWithCSS", false, "false"); } catch { /* 옛 브라우저 */ }
    const sync = () => {
      const s = document.getSelection();
      if (!s || !s.rangeCount || !el.contains(s.anchorNode)) return;
      saved.current = s.getRangeAt(0).cloneRange();
      const up = (pred: (e: HTMLElement) => boolean) => {
        for (let n: Node | null = s.anchorNode; n && n !== el; n = n.parentNode) if (n.nodeType === 1 && pred(n as HTMLElement)) return true;
        return false;
      };
      setOn({
        b: document.queryCommandState("bold"), i: document.queryCommandState("italic"), u: document.queryCommandState("underline"),
        big: Number(document.queryCommandValue("fontSize")) >= 4, // 크게(font size 5)를 CSS 20px로 그려서 브라우저는 4로 알려 줌. // 줄을 바꾼 뒤 아직 글자가 없을 때도 이어지는 크기까지
        code: up((e) => e.tagName === "PRE"),
      });
    };
    document.addEventListener("selectionchange", sync);
    api.current = {
      insertPics: (ps) => {
        const r = restore() ?? endRange(el);
        const frag = document.createDocumentFragment();
        for (const p of ps) frag.appendChild(picEl(p.n, p.url));
        const after = document.createElement("div"); after.appendChild(document.createElement("br"));
        frag.appendChild(after);
        r.deleteContents(); r.insertNode(frag);
        caretIn(after);
        emit();
      },
      removePic: (n) => { el.querySelectorAll(`[${PIC_ATTR}="${n}"]`).forEach((x) => x.remove()); emit(); },
      focus: () => el.focus(),
    };
    return () => { document.removeEventListener("selectionchange", sync); api.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function restore(): Range | null {
    const el = box.current!;
    const cur = document.getSelection();
    // 선택이 아직 글 칸 안이면 그대로 (다시 잡으면 방금 고른 꾸밈 — 예: "크게" 끔 — 이 풀림)
    if (cur && cur.rangeCount && document.activeElement === el && el.contains(cur.anchorNode)) return cur.getRangeAt(0);
    const r = saved.current;
    if (!r || !el.contains(r.commonAncestorContainer)) return null;
    el.focus();
    const s = document.getSelection()!;
    s.removeAllRanges(); s.addRange(r);
    return r;
  }

  const cmd = (name: string, value?: string) => { restore(); document.execCommand(name, false, value); emit(); };

  function codeBlock() {
    const el = box.current!;
    const r = restore() ?? endRange(el);
    for (let n: Node | null = r.startContainer; n && n !== el; n = n.parentNode) if ((n as HTMLElement).tagName === "PRE") return; // 이미 코드 안
    const text = r.toString();
    r.deleteContents();
    // 코드 블록은 줄 단위: 커서가 있는 줄(맨 바깥 조각) 뒤에 넣음 — 굵게·크게 같은 꾸밈 안에 들어가지 않게. 빈 줄이면 그 줄을 바꿈
    let line: Node | null = r.startContainer;
    while (line && line.parentNode !== el) line = line.parentNode;
    const pre = codeEl(text);
    const after = document.createElement("div"); after.appendChild(document.createElement("br"));
    if (!line) el.append(pre, after);
    else if (!(line.textContent || "").trim() && !(line as HTMLElement).querySelector?.(`[${PIC_ATTR}]`)) (line as ChildNode).replaceWith(pre, after);
    else (line as ChildNode).after(pre, after);
    caretIn(pre, !text);
    emit();
  }

  const press = (e: React.SyntheticEvent) => e.preventDefault(); // 단추를 눌러도 글 칸의 선택이 안 풀리게

  return (
    <div className={`rte${drag ? " drag" : ""}`}>
      <div className="rte-bar" role="toolbar" aria-label="글 꾸미기">
        <button type="button" className="rte-b" aria-label="굵게" aria-pressed={on.b} onMouseDown={press} onClick={() => cmd("bold")}><b>가</b></button>
        <button type="button" className="rte-b" aria-label="기울임" aria-pressed={on.i} onMouseDown={press} onClick={() => cmd("italic")}><i style={{ fontFamily: "serif" }}>가</i></button>
        <button type="button" className="rte-b" aria-label="밑줄" aria-pressed={on.u} onMouseDown={press} onClick={() => cmd("underline")}><u>가</u></button>
        <button type="button" className="rte-b rte-wide" aria-label="크게" aria-pressed={on.big} onMouseDown={press} onClick={() => cmd("fontSize", on.big ? "3" : "5")}>
          <span style={{ fontSize: 12 }}>가</span><span style={{ fontSize: 18, fontWeight: 900 }}>가</span>
        </button>
        <span className="rte-sep" aria-hidden="true" />
        <span className="rte-colors">
          <button type="button" className="rte-b" aria-label="글자색" aria-expanded={colorOpen} onMouseDown={press} onClick={() => setColorOpen((v) => !v)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 14L10 4l4 10M7.4 10.5h5.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><rect x="3" y="16" width="14" height="3" fill={COLORS.r} /></svg>
          </button>
          {colorOpen && (
            <span className="rte-pal" role="group" aria-label="색 고르기">
              {SWATCH.map((c) => (
                <button key={c.key} type="button" aria-label={c.name} title={c.name} onMouseDown={press} onClick={() => { cmd("foreColor", c.hex); setColorOpen(false); }}>
                  <span style={{ background: c.hex }} />
                </button>
              ))}
            </span>
          )}
        </span>
        <button type="button" className="rte-b rte-wide" aria-label="코드 블록" aria-pressed={on.code} onMouseDown={press} onClick={codeBlock}>
          <svg width="22" height="20" viewBox="0 0 22 20" aria-hidden="true"><path d="M7 5l-5 5 5 5M15 5l5 5-5 5M12.5 3l-3 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span className="grow" />
        {tools}
      </div>
      <div
        ref={box}
        className="rte-area"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="내용"
        spellCheck={false}
        onInput={emit}
        onBlur={emit}
        onKeyDown={(e) => {
          // 코드 블록 안 Enter = 줄바꿈 (새 블록으로 쪼개지 않게)
          if (e.key === "Enter" && !e.nativeEvent.isComposing && on.code) { e.preventDefault(); document.execCommand("insertText", false, "\n"); emit(); }
        }}
        onPaste={(e) => {
          e.preventDefault();
          const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
          if (files.length) { if (onFiles) onFiles(files); return; }
          const text = e.clipboardData.getData("text/plain");
          if (text) document.execCommand("insertText", false, text.replace(/\r\n/g, "\n"));
          emit();
        }}
        onDragOver={(e) => { if (onFiles && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          setDrag(false);
          const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
          e.preventDefault(); // 다른 곳의 꾸민 글을 끌어 넣지 않게 (글자만 받음)
          if (files.length) {
            if (!onFiles) return;
            const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
            const r = doc.caretRangeFromPoint?.(e.clientX, e.clientY);
            if (r && box.current?.contains(r.startContainer)) saved.current = r;
            onFiles(files);
            return;
          }
          const text = e.dataTransfer.getData("text/plain");
          if (text) { document.execCommand("insertText", false, text); emit(); }
        }}
      />
    </div>
  );
}

function endRange(el: HTMLElement): Range {
  const r = document.createRange();
  r.selectNodeContents(el); r.collapse(false);
  return r;
}

function caretIn(node: Node, start = false) {
  const r = document.createRange();
  r.selectNodeContents(node); r.collapse(start);
  const s = document.getSelection()!;
  s.removeAllRanges(); s.addRange(r);
}

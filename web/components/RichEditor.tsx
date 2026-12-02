"use client";
// 글 꾸미기 편집기 (2026-12-02 사용자: "한글처럼"): 도구 막대(굵게·기울임·밑줄·글자 크기 8~40pt·글자색·형광펜·코드 블록)를 누르면 바로 그 모양으로 보임.
// 글자색·형광펜은 엑셀처럼 기본 색 + 아래 밀대(색상·채도·밝기)로 아무 색 (2026-12-02 사용자).
// 저장은 lib/richText.ts 표시 글자만 (lib/richDom.ts serialize) — 붙여 넣은 글은 꾸밈 없이 글자만.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SIZE_MAX, SIZE_MIN, SIZE_STEP } from "@/lib/richText";
import { codeEl, fillEditor, picEl, PIC_ATTR, serialize } from "@/lib/richDom";

export type EditorApi = { insertPics: (p: { n: number; url: string }[]) => void; removePic: (n: number) => void; focus: () => void };

const INK = "#23191D";
const SIZES = Array.from({ length: (SIZE_MAX - SIZE_MIN) / SIZE_STEP + 1 }, (_, i) => SIZE_MIN + i * SIZE_STEP);
// 엑셀 "표준 색"과 회색 줄 (흰색은 글자색에서 뺌 — 흰 바탕에서 안 보임)
const TEXT_COLORS = ["#C00000", "#FF0000", "#FFC000", "#FFFF00", "#92D050", "#00B050", "#00B0F0", "#0070C0", "#002060", "#7030A0",
  "#262626", "#595959", "#7F7F7F", "#A6A6A6", "#B0244A", "#1F5FBF"];
const MARK_COLORS = ["#FFFF00", "#FFE699", "#C6EFCE", "#00FF00", "#BDD7EE", "#00FFFF", "#F8CBAD", "#FF99CC", "#E4C1F9", "#D9D9D9"];

function hslHex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => { const k = (n + h / 30) % 12; const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, "0"); };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

/** 색 고르기 판: 기본 색 칸 + 아래 밀대(색상·채도·밝기)와 미리보기 → "적용". */
function ColorPanel({ mode, onPick }: { mode: "text" | "mark"; onPick: (hex: string | null) => void }) {
  const [h, setH] = useState(mode === "text" ? 350 : 55);
  const [sat, setSat] = useState(mode === "text" ? 70 : 100);
  const [l, setL] = useState(mode === "text" ? 40 : 60);
  const hex = hslHex(h, sat, l);
  const press = (e: React.SyntheticEvent) => e.preventDefault();
  const list = mode === "text" ? TEXT_COLORS : MARK_COLORS;
  return (
    <div className="rte-panel" role="group" aria-label={mode === "text" ? "글자색" : "형광펜 색"}>
      <div className="rte-sw">
        <button type="button" className="rte-auto" onMouseDown={press} onClick={() => onPick(null)}>
          {mode === "text" ? <><span style={{ background: INK }} />기본</> : <><span className="none" />없음</>}
        </button>
        {list.map((c) => (
          <button key={c} type="button" aria-label={c} title={c} onMouseDown={press} onClick={() => onPick(c)}><span style={{ background: c }} /></button>
        ))}
      </div>
      <div className="rte-sliders">
        <label>색상<input type="range" min={0} max={360} value={h} onChange={(e) => setH(Number(e.target.value))}
          style={{ background: "linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)" }} /></label>
        <label>채도<input type="range" min={0} max={100} value={sat} onChange={(e) => setSat(Number(e.target.value))}
          style={{ background: `linear-gradient(90deg,${hslHex(h, 0, l)},${hslHex(h, 100, l)})` }} /></label>
        <label>밝기<input type="range" min={mode === "text" ? 5 : 30} max={mode === "text" ? 75 : 95} value={l} onChange={(e) => setL(Number(e.target.value))}
          style={{ background: `linear-gradient(90deg,${hslHex(h, sat, mode === "text" ? 5 : 30)},${hslHex(h, sat, 50)},${hslHex(h, sat, mode === "text" ? 75 : 95)})` }} /></label>
      </div>
      <div className="rte-pick">
        <span className="rte-prev" style={mode === "text" ? { color: hex } : { background: hex }}>가나다 Aa</span>
        <button type="button" className="btn" onMouseDown={press} onClick={() => onPick(hex)}>적용</button>
      </div>
    </div>
  );
}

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
  const [on, setOn] = useState({ b: false, i: false, u: false, size: 0, code: false });
  const [drag, setDrag] = useState(false);
  const [panel, setPanel] = useState<"" | "text" | "mark">("");
  const [lastText, setLastText] = useState("#C00000");
  const [lastMark, setLastMark] = useState("#FFFF00");
  const pendingSize = useRef(0);

  // 글자 크기: 브라우저 명령은 1~7단계뿐이라 7로 표시해 둔 뒤 그 자리를 pt로 바꿈 (요소를 그대로 둬서 선택이 안 풀림)
  const fixSizes = () => {
    box.current?.querySelectorAll('font[size="7"]').forEach((f) => {
      if (!pendingSize.current) return;
      f.removeAttribute("size");
      (f as HTMLElement).style.fontSize = `${pendingSize.current}pt`;
    });
  };
  const emit = () => { if (box.current) { fixSizes(); onChange(serialize(box.current)); } };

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
        size: (() => { // 커서 자리에 정해 둔 크기 (없으면 0 = 기본)
          for (let n: Node | null = s.anchorNode; n && n !== el; n = n.parentNode) {
            const fs = n.nodeType === 1 ? (n as HTMLElement).style.fontSize : "";
            const m = fs.match(/^([\d.]+)pt$/);
            if (m) return Number(m[1]);
          }
          return 0;
        })(),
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
  const setSize = (pt: number) => {
    restore();
    pendingSize.current = pt;
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand("fontSize", false, "7");
    emit();
    setOn((o) => ({ ...o, size: pt }));
  };
  const setColor = (mode: "text" | "mark", hex: string | null) => {
    restore();
    if (mode === "text") {
      document.execCommand("foreColor", false, hex ?? INK);
      if (hex) setLastText(hex);
    } else {
      // 형광펜: 배경색 명령은 CSS 방식에서만 모든 브라우저가 같게 동작
      document.execCommand("styleWithCSS", false, "true");
      if (!document.execCommand("hiliteColor", false, hex ?? "transparent")) document.execCommand("backColor", false, hex ?? "transparent");
      document.execCommand("styleWithCSS", false, "false");
      if (hex) setLastMark(hex);
    }
    setPanel("");
    emit();
  };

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
        <select className="rte-size" aria-label="글자 크기 (pt)" value={on.size || ""} onMouseDown={() => { const r = document.getSelection(); if (r?.rangeCount && box.current?.contains(r.anchorNode)) saved.current = r.getRangeAt(0).cloneRange(); }}
          onChange={(e) => { const v = Number(e.target.value); if (v) setSize(v); }}>
          <option value="">크기</option>
          {SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span className="rte-sep" aria-hidden="true" />
        <button type="button" className="rte-b" aria-label="글자색" aria-expanded={panel === "text"} onMouseDown={press} onClick={() => setPanel((p) => (p === "text" ? "" : "text"))}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 14L10 4l4 10M7.4 10.5h5.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><rect x="3" y="16" width="14" height="3" fill={lastText} /></svg>
        </button>
        <button type="button" className="rte-b" aria-label="형광펜" aria-expanded={panel === "mark"} onMouseDown={press} onClick={() => setPanel((p) => (p === "mark" ? "" : "mark"))}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 12l6.5-8.5 3.5 2.7L8.5 14.7zM5 12l-1.5 3.5 3.5-.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><rect x="3" y="16" width="14" height="3" fill={lastMark} /></svg>
        </button>
        <button type="button" className="rte-b rte-wide" aria-label="코드 블록" aria-pressed={on.code} onMouseDown={press} onClick={codeBlock}>
          <svg width="22" height="20" viewBox="0 0 22 20" aria-hidden="true"><path d="M7 5l-5 5 5 5M15 5l5 5-5 5M12.5 3l-3 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span className="grow" />
        {tools}
      </div>
      {panel && <ColorPanel key={panel} mode={panel} onPick={(hex) => setColor(panel, hex)} />}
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

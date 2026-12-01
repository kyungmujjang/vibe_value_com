"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { shrink, type Pic } from "@/lib/imageShrink";
import { compact, MAX_POST_IMAGES, token, TOKEN } from "@/lib/postImages";

type Num = Pic & { n: number }; // n = 본문 자리 표시 "[사진 n]"의 번호

type Edit = { id: number; head: string; title: string; body: string };

/** 글쓰기·수정 같은 양식. heads = 고를 수 있는 말머리 (운영자는 공지 포함). */
export default function WriteForm({ heads, edit, initialHead }: { heads: string[]; edit?: Edit; initialHead?: string }) {
  const router = useRouter();
  const [head, setHead] = useState<string>(edit && heads.includes(edit.head) ? edit.head : initialHead && heads.includes(initialHead) ? initialHead : heads[0]);
  const [title, setTitle] = useState(edit?.title ?? "");
  const [body, setBody] = useState(edit?.body ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // 글 중간 사진 (2026-12-01 사용자: "글 중간중간에 사진 붙여넣기"): 사진을 고르거나 붙여 넣으면 커서 자리에 "[사진 n]"이 들어가고,
  // 글 화면이 그 자리에 사진을 그림. 새 글만 (수정 땐 있던 사진 자리 표시를 옮기거나 지울 수만 있음).
  const [pics, setPics] = useState<Num[]>([]);
  const area = useRef<HTMLTextAreaElement>(null);
  const [drag, setDrag] = useState(false); // 사진을 끌어 오는 중 (글 칸 테두리 점선)

  async function add(files: File[]) {
    const room = MAX_POST_IMAGES - pics.length;
    const got: Pic[] = [];
    for (const f of files.slice(0, room)) { const p = await shrink(f, 1280, false); if (p) got.push(p); }
    if (!got.length) return;
    let next = Math.max(0, ...pics.map((p) => p.n)) + 1;
    const made = got.map((p) => ({ ...p, n: next++ }));
    const el = area.current;
    const at = el ? el.selectionStart : body.length;
    const insert = made.map((p) => token(p.n)).join("\n");
    const before = body.slice(0, at), after = body.slice(at);
    const text = `${before}${before && !before.endsWith("\n") ? "\n" : ""}${insert}${after.startsWith("\n") ? "" : "\n"}${after}`;
    setBody(text.slice(0, 10000));
    setPics((s) => [...s, ...made]);
    requestAnimationFrame(() => { const pos = text.length - after.length; el?.focus(); el?.setSelectionRange(pos, pos); });
  }

  function remove(p: Num) {
    setPics((all) => all.filter((x) => x !== p));
    setBody((b) => b.replace(TOKEN, (m, n: string) => (Number(n) === p.n ? "" : m)).replace(/\n{3,}/g, "\n\n"));
  }

  return (
    <form
      className="box"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setMsg("");
        let init: RequestInit;
        const c = compact(body, pics.map((p) => p.n)); // 본문에 남은 사진만, 나온 순서대로 1..k
        if (!edit && c.order.length) {
          const fd = new FormData();
          fd.set("head", head); fd.set("title", title); fd.set("body", c.body);
          c.order.forEach((n, i) => fd.append("images", pics.find((p) => p.n === n)!.blob, `s${i + 1}`));
          init = { method: "POST", body: fd };
        } else {
          init = { method: edit ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ head, title, body }) };
        }
        const res = await fetch(edit ? `/api/posts/${edit.id}` : "/api/posts", init).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        setBusy(false);
        if (res?.ok && data.id) { router.push(`/p/${data.id}`); router.refresh(); } else setMsg(data.error || "저장 실패");
      }}
    >
      <div className="inline">
        <label htmlFor="head" className="sr">말머리</label>
        <select id="head" className="input" style={{ flex: "none", width: 96 }} value={head} onChange={(e) => setHead(e.target.value)}>
          {heads.map((h) => <option key={h}>{h}</option>)}
        </select>
        <label htmlFor="title" className="sr">제목</label>
        <input id="title" className="input" placeholder="제목" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <label htmlFor="body" className="sr">내용</label>
      <textarea id="body" ref={area} className="input" rows={14} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)}
        onPaste={(e) => {
          if (edit) return;
          const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
          if (files.length) { e.preventDefault(); add(files); }
        }}
        // 사진 파일을 끌어다 놓기 (2026-12-01): 놓은 자리로 커서를 옮긴 뒤 그 자리에 "[사진 n]"
        onDragOver={(e) => { if (!edit && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          setDrag(false);
          if (edit) return;
          const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
          if (!files.length) return;
          e.preventDefault();
          const el = e.currentTarget;
          // 놓은 자리의 글자 위치 (지원하는 브라우저만, 아니면 지금 커서 자리)
          const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offset: number; offsetNode: Node } | null };
          const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY);
          if (pos && pos.offsetNode === el && pos.offset >= 0) {
            const nl = el.value.indexOf("\n", pos.offset); // 줄 중간을 자르지 않게 그 줄 끝에
            const at = nl < 0 ? el.value.length : nl;
            el.setSelectionRange(at, at);
          }
          add(files);
        }}
        style={drag ? { outline: "2px dashed var(--ink)", outlineOffset: 2 } : undefined} />
      {!edit && (
        <div className="w-pics">
          {pics.map((p) => (
            <span key={p.url} className="w-pic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" />
              <b>{p.n}</b>
              <button type="button" aria-label={`사진 ${p.n} 빼기`} onClick={() => remove(p)}>×</button>
            </span>
          ))}
          {pics.length < MAX_POST_IMAGES && (
            <label className="btn ghost w-add">
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="4" width="15" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" /><circle cx="7" cy="8.5" r="1.5" fill="currentColor" /><path d="M3 14l4-4 3 3 3-3 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
              사진 넣기
              <input type="file" accept="image/png,image/jpeg,image/webp,image/heic" multiple className="sr" onChange={(e) => { add(Array.from(e.target.files || [])); e.target.value = ""; }} />
            </label>
          )}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className="small" style={{ flex: 1 }}>키·비밀번호 붙여 넣지 말 것</span>
        <button type="submit" className="btn" disabled={busy || !title.trim() || !body.trim()} style={{ minHeight: 44 }}>{edit ? "수정" : "등록"}</button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

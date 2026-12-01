"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { shrink, type Pic } from "@/lib/imageShrink";

const MAX_IMAGES = 5; // lib/appStore.ts POST_IMAGES와 같게 (그 파일은 서버 전용)

type Edit = { id: number; head: string; title: string; body: string };

/** 글쓰기·수정 같은 양식. heads = 고를 수 있는 말머리 (운영자는 공지 포함). */
export default function WriteForm({ heads, edit, initialHead }: { heads: string[]; edit?: Edit; initialHead?: string }) {
  const router = useRouter();
  const [head, setHead] = useState<string>(edit && heads.includes(edit.head) ? edit.head : initialHead && heads.includes(initialHead) ? initialHead : heads[0]);
  const [title, setTitle] = useState(edit?.title ?? "");
  const [body, setBody] = useState(edit?.body ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pics, setPics] = useState<Pic[]>([]); // 사진 (새 글만, 2026-12-01 사용자: 모든 글에 사진)

  async function pick(f: FileList | null) {
    const out: Pic[] = [];
    for (const file of Array.from(f || []).slice(0, MAX_IMAGES - pics.length)) {
      const p = await shrink(file, 1280, false);
      if (p) out.push(p);
    }
    if (out.length) setPics((s) => [...s, ...out]);
  }
  return (
    <form
      className="box"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setMsg("");
        let init: RequestInit;
        if (!edit && pics.length) {
          const fd = new FormData();
          fd.set("head", head); fd.set("title", title); fd.set("body", body);
          pics.forEach((p, i) => fd.append("images", p.blob, `s${i}`));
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
      <textarea id="body" className="input" rows={14} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} />
      {!edit && (
        <div className="app-shots">
          {pics.map((p, i) => (
            <span key={p.url} className="app-shot">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`사진 ${i + 1}`} />
              <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => setPics((all) => all.filter((x) => x !== p))}>×</button>
            </span>
          ))}
          {pics.length < MAX_IMAGES && (
            <label className="app-shot app-shot-add">
              <span>{`사진 ${pics.length}/${MAX_IMAGES}`}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/heic" multiple className="sr" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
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

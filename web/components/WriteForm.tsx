"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { WRITE_HEADS } from "@/lib/post";

export default function WriteForm() {
  const router = useRouter();
  const [head, setHead] = useState<string>("잡담");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="box"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setMsg("");
        const res = await fetch("/api/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ head, title, body }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        setBusy(false);
        if (res?.ok && data.id) router.push(`/p/${data.id}`); else setMsg(data.error || "저장 실패");
      }}
    >
      <div className="inline">
        <label htmlFor="head" className="sr">말머리</label>
        <select id="head" className="input" style={{ flex: "none", width: 96 }} value={head} onChange={(e) => setHead(e.target.value)}>
          {WRITE_HEADS.map((h) => <option key={h}>{h}</option>)}
        </select>
        <label htmlFor="title" className="sr">제목</label>
        <input id="title" className="input" placeholder="제목" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <label htmlFor="body" className="sr">내용</label>
      <textarea id="body" className="input" rows={14} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} />
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className="small" style={{ flex: 1 }}>점수 글은 점수 내기 결과에서 · 키·비밀번호 붙여 넣지 말 것</span>
        <button type="submit" className="btn" disabled={busy} style={{ minHeight: 44 }}>등록</button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

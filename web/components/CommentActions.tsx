"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 비회원 댓글 옆 "수정 · 삭제": 작성할 때 정한 비밀번호로 확인.
export default function CommentActions({ id, body }: { id: number; body: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"" | "edit" | "delete">("");
  const [pw, setPw] = useState("");
  const [text, setText] = useState(body);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/comments/${id}`, {
        method: mode === "edit" ? "PATCH" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "edit" ? { password: pw, body: text } : { password: pw }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setMsg(data.error || "실패");
      else {
        setMode("");
        setPw("");
        router.refresh();
      }
    } catch {
      setMsg("실패");
    } finally {
      setBusy(false);
    }
  }

  if (!mode) {
    return (
      <span className="c-acts">
        <button type="button" onClick={() => setMode("edit")}>수정</button>
        <button type="button" onClick={() => setMode("delete")}>삭제</button>
      </span>
    );
  }
  return (
    <form onSubmit={submit} className="c-edit">
      {mode === "edit" && (
        <textarea className="input" rows={3} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} aria-label="수정할 댓글" />
      )}
      <div className="inline">
        <input className="input" type="password" autoComplete="current-password" placeholder="비밀번호" value={pw} maxLength={64}
          onChange={(e) => setPw(e.target.value)} aria-label="댓글 비밀번호" />
        <button type="submit" className="btn" disabled={busy}>{mode === "edit" ? "수정" : "삭제"}</button>
        <button type="button" className="btn ghost" onClick={() => { setMode(""); setMsg(""); }}>취소</button>
      </div>
      {mode === "delete" && <span className="small">삭제 = 완전 삭제 · 되돌릴 수 없음</span>}
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

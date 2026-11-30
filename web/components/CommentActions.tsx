"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { userFixable } from "./CommentForm";

// 댓글 "수정 · 삭제": 비회원 댓글은 작성 때 정한 비밀번호로, 회원 본인 댓글(member)은 로그인으로 확인 (2026-11-30).
// 서버 쪽 실패는 글자 없이 버튼이 "다시 수정·삭제", 비밀번호 틀림 같은 입력 오류만 짧게.
export default function CommentActions({ id, body, member = false }: { id: number; body: string; member?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"" | "edit" | "delete">("");
  const [pw, setPw] = useState("");
  const [text, setText] = useState(body);
  const [msg, setMsg] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setFailed(false);
    const payload = mode === "edit" ? { body: text, ...(member ? {} : { password: pw }) } : member ? {} : { password: pw };
    try {
      const res = await fetch(`/api/comments/${id}`, {
        method: mode === "edit" ? "PATCH" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const wrongPw = res.status === 403 && /비밀번호/.test(data.error || "");
        if ((userFixable(res.status, data.error) || wrongPw) && data.error) setMsg(data.error);
        else setFailed(true);
      } else {
        setMode("");
        setPw("");
        router.refresh();
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const open = (m: "edit" | "delete") => { setMode(m); setMsg(""); setFailed(false); };

  if (!mode) {
    return (
      <span className="c-acts">
        <button type="button" onClick={() => open("edit")}>수정</button>
        <button type="button" onClick={() => open("delete")}>삭제</button>
      </span>
    );
  }
  const label = mode === "edit" ? "수정" : "삭제";
  const ready = (member || pw.length >= 4) && (mode !== "edit" || text.trim().length > 0);
  return (
    <form onSubmit={submit} className="c-edit">
      {mode === "edit" && (
        <textarea className="input" rows={3} maxLength={400} value={text} onChange={(e) => { setText(e.target.value); setMsg(""); }} aria-label="수정할 댓글" />
      )}
      <div className="inline">
        {!member && (
          <input className="input" type="password" autoComplete="current-password" placeholder="비밀번호" value={pw} maxLength={64}
            onChange={(e) => { setPw(e.target.value); setMsg(""); }} aria-label="댓글 비밀번호" />
        )}
        <button type="submit" className="btn" disabled={busy || !ready}>{failed ? `다시 ${label}` : label}</button>
        <button type="button" className="btn ghost" onClick={() => { setMode(""); setMsg(""); setFailed(false); }}>취소</button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

"use client";
import { useState } from "react";

const REASONS = ["스팸·광고", "욕설·혐오", "개인정보·비밀 키", "남의 앱 점수", "기타"];

// 글·댓글 신고. 같은 대상은 한 번만 저장 (서버). 자동 가림 없음.
export default function ReportButton({ target, targetId }: { target: "post" | "comment"; targetId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return setMsg("사유 선택");
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, targetId, reason }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setMsg(data.error || "실패");
      else {
        setOpen(false);
        setMsg("신고 접수됨");
      }
    } catch {
      setMsg("실패");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <span className="c-acts">
        <button type="button" onClick={() => { setOpen(true); setMsg(""); }}>신고</button>
        {msg && <span className="small" role="status">{msg}</span>}
      </span>
    );
  }
  return (
    <form onSubmit={submit} className="report">
      <select className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="신고 사유">
        <option value="">사유</option>
        {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <button type="submit" className="btn" disabled={busy}>신고</button>
      <button type="button" className="btn ghost" onClick={() => setOpen(false)}>취소</button>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

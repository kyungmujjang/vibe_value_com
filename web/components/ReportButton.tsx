"use client";
import { useState } from "react";

const REASONS = ["스팸·광고", "욕설·혐오", "개인정보·비밀 키", "남의 앱 점수", "기타"];

// 글·댓글 신고. 같은 대상은 한 번만 저장 (서버). 자동 가림 없음.
// 안내·결과 문구 없음: 사유를 고르기 전엔 신고 버튼이 꺼져 있고, 접수되면 버튼 글자가 "신고됨"으로 바뀜.
export default function ReportButton({ target, targetId }: { target: "post" | "comment"; targetId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    try {
      const res = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, targetId, reason }) });
      if (res.ok || res.status === 409) { setDone(true); setOpen(false); }
    } catch {
      /* 실패하면 양식이 그대로 남음 → 다시 누르면 됨 */
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <span className="c-acts">
        <button type="button" disabled={done} onClick={() => setOpen(true)}>{done ? "신고됨" : "신고"}</button>
      </span>
    );
  }
  return (
    <form onSubmit={submit} className="report">
      <select className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="신고 사유">
        <option value="">사유</option>
        {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <button type="submit" className="btn" disabled={busy || !reason}>신고</button>
      <button type="button" className="btn ghost" onClick={() => setOpen(false)}>취소</button>
    </form>
  );
}

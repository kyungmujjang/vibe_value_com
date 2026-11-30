"use client";
import { useState } from "react";
import { REPORT_REASONS } from "@/lib/post";

// 사유 목록은 서버(lib/post)와 같은 것. "악성 링크"는 앱 링크가 있는 글에만. 저장 값은 그대로 두고 보이는 이름만 바꾼 것 하나.
const LABEL: Record<string, string> = { "남의 앱 점수": "남의 앱 점검 결과" };

/** 신고 양식만 (사유 고르기 + 신고 + 취소). 접수되면 onDone, 실패하면 양식 그대로 → 다시 누르면 됨. */
export function ReportForm({ target, targetId, withLink = false, onDone, onCancel }: { target: "post" | "comment"; targetId: number; withLink?: boolean; onDone: () => void; onCancel: () => void }) {
  const reasons = REPORT_REASONS.filter((r) => r !== "악성 링크" || withLink);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false); // 실패하면 버튼이 "다시 신고" (2026-11-30, 다른 버튼과 같은 규칙)

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    try {
      const res = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, targetId, reason }) });
      if (res.ok || res.status === 409) onDone();
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="report">
      <select className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="신고 사유">
        <option value="">사유</option>
        {reasons.map((r) => <option key={r} value={r}>{LABEL[r] || r}</option>)}
      </select>
      <button type="submit" className="btn" disabled={busy || !reason}>{failed ? "다시 신고" : "신고"}</button>
      <button type="button" className="btn ghost" onClick={onCancel}>취소</button>
    </form>
  );
}

// 글 신고 버튼. 같은 대상은 한 번만 저장 (서버). 자동 가림은 악성 링크 3건 → AI 검토뿐.
// 안내·결과 문구 없음: 사유를 고르기 전엔 신고 버튼이 꺼져 있고, 접수되면 버튼 글자가 "신고됨"으로 바뀜.
export default function ReportButton({ target, targetId, withLink = false }: { target: "post" | "comment"; targetId: number; withLink?: boolean }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  if (!open) {
    return (
      <span className="c-acts">
        <button type="button" disabled={done} onClick={() => setOpen(true)}>{done ? "신고됨" : "신고"}</button>
      </span>
    );
  }
  return <ReportForm target={target} targetId={targetId} withLink={withLink} onDone={() => { setDone(true); setOpen(false); }} onCancel={() => setOpen(false)} />;
}

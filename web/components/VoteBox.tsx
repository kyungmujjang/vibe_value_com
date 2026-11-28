"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 추천·비추: 누르면 켜짐, 같은 쪽 다시 누르면 취소, 반대쪽 누르면 바뀜. 한 사람(IP 해시) 기준은 서버가 지킴.
export default function VoteBox({ postId, up, down, mine }: { postId: number; up: number; down: number; mine: 0 | 1 | -1 }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function vote(kind: 1 | -1) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/votes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId, kind }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setMsg(data.error || "실패");
      else router.refresh();
    } catch {
      setMsg("실패");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="votes">
      <button type="button" className={`vote up${mine === 1 ? " on" : ""}`} disabled={busy} onClick={() => vote(1)}
        aria-pressed={mine === 1} aria-label={`추천 ${up}${mine === 1 ? " (누름 · 다시 누르면 취소)" : ""}`}>추천 <b>{up}</b></button>
      <button type="button" className={`vote down${mine === -1 ? " on" : ""}`} disabled={busy} onClick={() => vote(-1)}
        aria-pressed={mine === -1} aria-label={`비추 ${down}${mine === -1 ? " (누름 · 다시 누르면 취소)" : ""}`}>비추 <b>{down}</b></button>
      {mine !== 0 && <span className="small">다시 누르면 취소</span>}
      {msg && <span className="err" role="status">{msg}</span>}
    </div>
  );
}

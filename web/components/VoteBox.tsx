"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 추천·비추: 글마다 한 번 (서버가 IP 해시로 막음).
export default function VoteBox({ postId, up, down }: { postId: number; up: number; down: number }) {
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
      <button type="button" className="vote up" disabled={busy} onClick={() => vote(1)} aria-label={`추천 ${up}`}>추천 <b>{up}</b></button>
      <button type="button" className="vote down" disabled={busy} onClick={() => vote(-1)} aria-label={`비추 ${down}`}>비추 <b>{down}</b></button>
      {msg && <span className="err" role="status">{msg}</span>}
    </div>
  );
}

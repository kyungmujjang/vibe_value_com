"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BEST_MIN_UP } from "@/lib/post";
import { Banana } from "./VoteIcons";

// 추천(바나나): 누르면 켜짐, 다시 누르면 취소. 한 사람(IP 해시) 기준은 서버가 지킴. 비추(오이)는 2026-11-30에 뺌 (작은 커뮤니티에서 새로 온 사람에게 상처).
// 버튼 옆 안내·결과 문구 없음 (CLAUDE.md "버튼 옆 안내 문구 금지"). 상태는 버튼 색으로만, 실패하면 그대로.
export default function VoteBox({ postId, up, mine }: { postId: number; up: number; mine: 0 | 1 | -1 }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function vote(kind: 1) {
    setBusy(true);
    try {
      const res = await fetch("/api/votes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId, kind }) });
      if (res.ok) router.refresh();
    } catch {
      /* 실패하면 숫자가 그대로 → 다시 누르면 됨 */
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="votes">
      <button type="button" className={`vote up${mine === 1 ? " on" : ""}`} disabled={busy} onClick={() => vote(1)}
        aria-pressed={mine === 1} aria-label={`추천 ${up}`}><Banana peeled={up >= BEST_MIN_UP} /><b>{up}</b></button>
    </div>
  );
}

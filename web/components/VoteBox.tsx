"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BEST_MIN_UP } from "@/lib/post";
import { Banana } from "./VoteIcons";

// 추천(바나나): 누르면 켜짐, 다시 누르면 취소. 한 사람(IP 해시) 기준은 서버가 지킴. 비추(오이)는 2026-11-30에 뺌.
// 버튼 옆 안내·결과 문구 없음. 누르는 순간 버튼이 먼저 바뀌고(눌림·숫자), 실패하면 원래대로 되돌아감 (2026-11-30).
export default function VoteBox({ postId, up, mine , canUndo = true }: { postId: number; up: number; mine: 0 | 1 | -1 ; canUndo?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<{ on: boolean; n: number } | null>(null); // 누른 직후 보여 줄 값 (서버 응답 전)
  useEffect(() => setView(null), [up, mine]); // 서버 값이 새로 오면 그것을 따름
  const on = view ? view.on : mine === 1;
  const n = view ? view.n : up;

  async function vote() {
    if (on && !canUndo) return; // 손님은 추천 취소 없음 (같은 IP의 다른 사람 표를 지우지 않게, 2026-12-02)
    const before = { on, n };
    setView({ on: !on, n: on ? Math.max(0, n - 1) : n + 1 });
    setBusy(true);
    try {
      const res = await fetch("/api/votes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId, kind: 1 }) });
      if (res.ok) router.refresh();
      else setView(before);
    } catch {
      setView(before);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="votes">
      <button type="button" className={`vote up${on ? " on" : ""}`} disabled={busy} onClick={vote}
        aria-pressed={on} aria-label={`추천 ${n}`}><Banana peeled={n >= BEST_MIN_UP} /><b>{n}</b></button>
    </div>
  );
}

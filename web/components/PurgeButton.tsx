"use client";
// 운영자: 글·댓글 완전 삭제 (2026-12-01 숨긴 것만 → 2026-12-02 어느 것이든). "삭제하시겠습니까?" 확인 창(2026-12-07 사용자), 사진까지 지움. 되돌릴 수 없음.
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PurgeButton({ target, id, after, label = "완전 삭제" }: { target: "post" | "comment"; id: number; after?: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy}
      onClick={async () => {
        if (!window.confirm("삭제하시겠습니까?")) return;
        setBusy(true);
        const res = await fetch("/api/mod", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, id, purge: true }) }).catch(() => null);
        setBusy(false);
        if (res?.ok) { if (after) router.push(after); router.refresh(); }
      }}>{label}</button>
  );
}

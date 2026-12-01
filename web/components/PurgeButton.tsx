"use client";
// 운영자: 글·댓글 완전 삭제 (2026-12-01 숨긴 것만 → 2026-12-02 어느 것이든). 한 번 더 눌러야 지워짐("삭제 확인"), 사진까지 지움. 되돌릴 수 없음.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function PurgeButton({ target, id, after, label = "완전 삭제" }: { target: "post" | "comment"; id: number; after?: string; label?: string }) {
  const router = useRouter();
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 4000); return () => clearTimeout(t); }, [arm]);
  return (
    <button type="button" className={arm ? "danger" : ""} disabled={busy}
      onClick={async () => {
        if (!arm) { setArm(true); return; }
        setBusy(true);
        const res = await fetch("/api/mod", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, id, purge: true }) }).catch(() => null);
        setBusy(false); setArm(false);
        if (res?.ok) { if (after) router.push(after); router.refresh(); }
      }}>{arm ? "삭제 확인" : label}</button>
  );
}

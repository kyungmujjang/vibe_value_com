"use client";
// 운영 화면: 정지 해제 (2026-12-02). 한 번 더 눌러야 풀림.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function LiftBanButton({ id }: { id: number }) {
  const router = useRouter();
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 4000); return () => clearTimeout(t); }, [arm]);
  return (
    <button type="button" className={arm ? "danger" : ""} disabled={busy}
      onClick={async () => {
        if (!arm) { setArm(true); return; }
        setBusy(true);
        const r = await fetch("/api/mod/ban", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ liftId: id }) }).catch(() => null);
        setBusy(false); setArm(false);
        if (r?.ok || r?.status === 409) router.refresh(); else setFailed(true);
      }}>{arm ? "해제 확인" : failed ? "다시 해제" : "해제"}</button>
  );
}

"use client";
// 회원 탈퇴 (2026-12-01): 한 번 더 눌러야 탈퇴 — 버튼 글자가 "탈퇴 확인"으로 바뀜. 실패하면 "다시 탈퇴".
import { useEffect, useState } from "react";

export default function WithdrawButton() {
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 4000); return () => clearTimeout(t); }, [arm]);
  return (
    <button type="button" className={`btn ${arm ? "brand" : "ghost"}`} disabled={busy} style={{ minHeight: 44 }}
      onClick={async () => {
        if (!arm) { setArm(true); return; }
        setBusy(true);
        const res = await fetch("/api/profile", { method: "DELETE" }).catch(() => null);
        setBusy(false); setArm(false);
        if (res?.ok) { window.location.href = "/"; return; }
        setFailed(true);
      }}>{busy ? "탈퇴 중" : arm ? "탈퇴 확인" : failed ? "다시 탈퇴" : "회원 탈퇴"}</button>
  );
}

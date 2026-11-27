"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function NicknameForm({ next }: { next: string }) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="box"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setMsg("");
        const res = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nickname: nick }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        setBusy(false);
        if (res?.ok) { router.replace(next); router.refresh(); } else setMsg(data.error || "저장 실패");
      }}
    >
      <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>닉네임 (한글·영문·숫자·_ 2~12자)
        <input className="input" value={nick} maxLength={12} onChange={(e) => setNick(e.target.value)} autoFocus />
      </label>
      <button type="submit" className="btn yellow" disabled={busy} style={{ minHeight: 48 }}>시작</button>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

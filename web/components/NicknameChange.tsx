"use client";
// 닉네임 바꾸기 (2026-12-01): 30일에 한 번. 상태는 버튼으로("바꾸는 중"·"다시 바꾸기"), 고쳐야 하는 오류만 입력칸 아래.
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function NicknameChange({ current, until, locked }: { current: string; until: string | null; locked: boolean }) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const off = locked || !!until;
  const v = nick.trim();
  return (
    <form className="nick-change" onSubmit={async (e) => {
      e.preventDefault();
      if (off || v.length < 2 || v === current) return;
      setBusy(true); setMsg(""); setFailed(false);
      const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nickname: v }) }).catch(() => null);
      const data = res ? await res.json().catch(() => ({})) : {};
      setBusy(false);
      if (res?.ok) { setNick(""); router.refresh(); return; }
      if (res && res.status < 500) setMsg(data.error || ""); else setFailed(true);
    }}>
      <label className="small" htmlFor="nick-new">새 닉네임 · 한글·영문·숫자·_ 2~12자 · 30일에 한 번</label>
      <div className="nick-row">
        <input id="nick-new" className="input" value={nick} maxLength={12} disabled={off} placeholder={current}
          onChange={(e) => { setNick(e.target.value); setMsg(""); }} />
        <button type="submit" className="btn" disabled={off || busy || v.length < 2 || v === current} style={{ minHeight: 44 }}>
          {locked ? "운영자는 못 바꿈" : until ? `${until}부터` : busy ? "바꾸는 중" : failed ? "다시 바꾸기" : "바꾸기"}
        </button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

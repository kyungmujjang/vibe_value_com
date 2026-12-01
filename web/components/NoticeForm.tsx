"use client";
// 운영 화면: 사이트 알림 띠 (2026-12-02). 글 120자 + 누르면 갈 곳(선택, 우리 사이트 주소) + 켜기/끄기. 상태는 버튼 글자로.
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function NoticeForm({ text: t0, link: l0, enabled }: { text: string; link: string; enabled: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(t0);
  const [link, setLink] = useState(l0);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<"" | "on" | "off">("");
  const [failed, setFailed] = useState(false);
  const send = async (on: boolean) => {
    setBusy(on ? "on" : "off"); setMsg(""); setFailed(false);
    const r = await fetch("/api/mod/notice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, link, enabled: on }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok) { router.refresh(); return; }
    if (r?.status === 400) setMsg(d.error || ""); else setFailed(true);
  };
  return (
    <div className="notice-form">
      <input className="input" value={text} maxLength={120} placeholder="알림 한 줄 (예: 점검 12/3 02:00~03:00)" aria-label="알림 글"
        onChange={(e) => { setText(e.target.value); setMsg(""); }} />
      <input className="input" value={link} maxLength={200} placeholder="누르면 갈 곳 (선택, 예: /p/123)" aria-label="알림 링크"
        onChange={(e) => { setLink(e.target.value); setMsg(""); }} />
      {msg && <span className="err" role="alert">{msg}</span>}
      <div className="notice-acts">
        <button type="button" className="btn brand" disabled={!!busy || !text.trim()} onClick={() => send(true)}>
          {busy === "on" ? "저장 중" : failed ? "다시 켜기" : enabled ? "바꿔서 켜기" : "켜기"}
        </button>
        {enabled && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => send(false)}>{busy === "off" ? "끄는 중" : "끄기"}</button>}
      </div>
    </div>
  );
}

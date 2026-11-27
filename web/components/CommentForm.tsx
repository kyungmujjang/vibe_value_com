"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: { sitekey: string; callback: (t: string) => void }) => string; reset: (id?: string) => void } }
}

// 비회원 댓글: 닉네임(기본 ㅇㅇ) + 비밀번호 + 사람 확인. 링크는 회원만 (서버에서 다시 검사).
export default function CommentForm({ postId, siteKey }: { postId: number; siteKey: string }) {
  const router = useRouter();
  const [nick, setNick] = useState("ㅇㅇ");
  const [pw, setPw] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const token = useRef("");
  const widget = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!siteKey || !widget.current) return;
    const mount = () => {
      if (window.turnstile && widget.current && !widgetId.current) {
        widgetId.current = window.turnstile.render(widget.current, { sitekey: siteKey, callback: (t) => (token.current = t) });
      }
    };
    if (window.turnstile) return mount();
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    s.onload = mount;
    document.head.appendChild(s);
  }, [siteKey]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, nick, password: pw, body, captcha: token.current }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMsg(data.error || "등록 실패");
      } else {
        setBody("");
        setPw("");
        router.refresh();
      }
    } catch {
      setMsg("등록 실패");
    } finally {
      token.current = "";
      if (window.turnstile && widgetId.current) window.turnstile.reset(widgetId.current);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="box" style={{ marginTop: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
        <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>닉네임
          <input className="input" value={nick} maxLength={12} onChange={(e) => setNick(e.target.value)} />
        </label>
        <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>비밀번호
          <input className="input" type="password" autoComplete="new-password" value={pw} maxLength={64} onChange={(e) => setPw(e.target.value)} />
        </label>
      </div>
      <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>댓글
        <textarea className="input" rows={3} maxLength={400} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      {siteKey && <div ref={widget} />}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className="small" style={{ flex: 1 }}>비회원 · IP 앞자리 표시 · 링크는 회원만 · 사람 확인 Cloudflare · <a href="/privacy">개인정보처리방침</a></span>
        <button type="submit" className="btn" disabled={busy}>등록</button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

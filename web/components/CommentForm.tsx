"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: { sitekey: string; callback: (t: string) => void }) => string; reset: (id?: string) => void } }
}

const MIN_PW = 4; // lib/comment.ts MIN_PW와 같게 (그 파일은 서버 전용이라 가져오지 않음)

/** 입력을 고쳐야 하는 오류만 글자로 (400·413, 횟수 다 씀). 나머지는 버튼이 "다시 등록" (버튼 옆 결과 문구 금지, 2026-11-30). */
export function userFixable(status: number, error: string | undefined): boolean {
  return status === 400 || status === 413 || (status === 429 && /너무 많음/.test(error || ""));
}

// 회원(닉네임 있음): 본문 + 등록만. 비회원: 닉네임(기본 손님) + 비밀번호 + 사람 확인. 링크는 회원만 (서버에서 다시 검사).
// 답글 (2026-12-02): parentId가 있으면 그 댓글의 답글 양식 (댓글 "⋯ → 답글"에서 열림, 다 쓰면 닫힘)
export default function CommentForm({ postId, siteKey, member, parentId, onDone, onCancel }: { postId: number; siteKey: string; member: string | null; parentId?: number; onDone?: () => void; onCancel?: () => void }) {
  const router = useRouter();
  const [nick, setNick] = useState("손님");
  const [pw, setPw] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // 손님은 본문 칸만 먼저, 누르거나 쓰기 시작하면 닉네임·비밀번호·사람 확인이 펼쳐짐 (2026-11-30 사용자 결정)
  const [open, setOpen] = useState(false);
  const token = useRef("");
  const widget = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (member || !open || !siteKey || !widget.current) return;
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
  }, [siteKey, member, open]);

  const ready = body.trim().length > 0 && (member !== null || pw.length >= MIN_PW);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setMsg("");
    setFailed(false);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(member ? { postId, body } : { postId, nick, password: pw, body, captcha: token.current }), ...(parentId ? { parentId } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (userFixable(res.status, data.error) && data.error) setMsg(data.error);
        else setFailed(true);
      } else {
        setBody("");
        setPw("");
        onDone?.();
        router.refresh();
      }
    } catch {
      setFailed(true);
    } finally {
      token.current = "";
      if (window.turnstile && widgetId.current) window.turnstile.reset(widgetId.current);
      setBusy(false);
    }
  }

  const edit = (f: () => void) => { f(); setMsg(""); setFailed(false); };

  return (
    <form onSubmit={submit} className={`cform${parentId ? " creply" : ""}`}>
      <label className="field">{member ? <b className="cform-me">{member}</b> : parentId ? "답글" : "댓글"}
        <textarea className="input" rows={parentId ? 2 : 3} maxLength={400} value={body} autoFocus={!!parentId} onFocus={() => setOpen(true)} onChange={(e) => edit(() => { setBody(e.target.value); setOpen(true); })} />
      </label>
      {!member && open && (
        <div className="cform-who">
          <label className="field">닉네임
            <input className="input" value={nick} maxLength={12} onChange={(e) => edit(() => setNick(e.target.value))} />
          </label>
          <label className="field">비밀번호 (수정·삭제용, 4자 이상)
            <input className="input" type="password" autoComplete="new-password" value={pw} maxLength={64} onChange={(e) => edit(() => setPw(e.target.value))} />
          </label>
        </div>
      )}
      {msg && <span className="err" role="alert">{msg}</span>}
      {!member && open && siteKey && <div ref={widget} />}
      <div className="cform-go">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>취소</button>}
        <button type="submit" className="btn" disabled={busy || !ready}>{busy ? "등록 중" : failed ? "다시 등록" : "등록"}</button>
      </div>
    </form>
  );
}

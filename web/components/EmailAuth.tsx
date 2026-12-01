"use client";
// 이메일·비밀번호 화면 조각 (2026-12-01): 로그인·가입·재설정 메일·새 비밀번호.
// 화면 규칙: 상태는 버튼 글자·꺼짐으로, 고쳐야 할 입력 오류만 입력칸 아래 짧게(버건디).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTurnstile } from "./useTurnstile";

type Res = { ok: boolean; status: number; data: { error?: string; next?: string } };
async function post(url: string, body: unknown): Promise<Res> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return { ok: !!r?.ok, status: r?.status ?? 0, data: r ? await r.json().catch(() => ({})) : {} };
}
// 입력을 고쳐야 하는 오류만 문구로 (그 밖은 버튼이 "다시 …"로 바뀜)
const fixable = (r: Res) => r.status === 400 || r.status === 429 ? r.data.error || "" : "";

function Field({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="small field">{label}<input className="input" {...p} /></label>;
}

export function EmailLogin({ siteKey, next }: { siteKey: string; next: string }) {
  const router = useRouter();
  const ts = useTurnstile(siteKey);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [state, setState] = useState<"" | "busy" | "failed" | "unconfirmed" | "resending" | "resent">("");
  const ready = email.includes("@") && pw.length > 0;
  return (
    <form className="email-auth" onSubmit={async (e) => {
      e.preventDefault();
      if (!ready || state === "busy") return;
      setState("busy"); setMsg("");
      const r = await post("/api/auth/email/login", { email, password: pw, captcha: ts.take(), next });
      ts.reset();
      if (r.ok) { router.replace(r.data.next || "/"); router.refresh(); return; }
      if (r.status === 403 && r.data.error === "unconfirmed") { setState("unconfirmed"); return; }
      setMsg(fixable(r)); setState(fixable(r) ? "" : "failed");
    }}>
      <Field label="이메일" type="email" autoComplete="email" value={email} maxLength={254} onChange={(e) => { setEmail(e.target.value); setMsg(""); }} />
      <Field label="비밀번호" type="password" autoComplete="current-password" value={pw} maxLength={200} onChange={(e) => { setPw(e.target.value); setMsg(""); }} />
      <div ref={ts.box} className="ts" />
      {msg && <span className="err" role="alert">{msg}</span>}
      {state === "unconfirmed" || state === "resending" || state === "resent" ? (
        <button type="button" className="btn ghost" disabled={state !== "unconfirmed"} style={{ minHeight: 48 }}
          onClick={async () => {
            setState("resending");
            const r = await post("/api/auth/email/resend", { email, captcha: ts.take() });
            ts.reset();
            if (r.ok) setState("resent"); else { setMsg(fixable(r)); setState("unconfirmed"); }
          }}>{state === "resent" ? "인증 메일 보냄 · 메일함 확인" : state === "resending" ? "보내는 중" : "이메일 인증 안 됨 · 인증 메일 다시 받기"}</button>
      ) : (
        <button type="submit" className="btn" disabled={!ready || state === "busy"} style={{ minHeight: 48 }}>
          {state === "busy" ? "로그인 중" : state === "failed" ? "다시 로그인" : "이메일로 로그인"}
        </button>
      )}
    </form>
  );
}

export function EmailSignup({ siteKey }: { siteKey: string }) {
  const ts = useTurnstile(siteKey);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState("");
  const [state, setState] = useState<"" | "busy" | "failed" | "sent" | "resending">("");
  const sent = state === "sent" || state === "resending";
  const mismatch = pw2.length > 0 && pw !== pw2;
  const ready = email.includes("@") && pw.length >= 8 && pw === pw2;
  return (
    <form className="email-auth" onSubmit={async (e) => {
      e.preventDefault();
      if (!ready || state === "busy" || sent) return;
      setState("busy"); setMsg("");
      const r = await post("/api/auth/email/signup", { email, password: pw, captcha: ts.take() });
      ts.reset();
      if (r.ok) { setState("sent"); return; }
      setMsg(fixable(r)); setState(fixable(r) ? "" : "failed");
    }}>
      <Field label="이메일" type="email" autoComplete="email" value={email} maxLength={254} disabled={sent} onChange={(e) => { setEmail(e.target.value); setMsg(""); }} />
      <Field label="비밀번호 · 영문·숫자 섞어 8자 이상" type="password" autoComplete="new-password" value={pw} maxLength={72} disabled={sent} onChange={(e) => { setPw(e.target.value); setMsg(""); }} />
      <Field label="비밀번호 확인" type="password" autoComplete="new-password" value={pw2} maxLength={72} disabled={sent} onChange={(e) => setPw2(e.target.value)} />
      {mismatch && <span className="err" role="alert">비밀번호가 다름</span>}
      <div ref={ts.box} className="ts" />
      {msg && <span className="err" role="alert">{msg}</span>}
      <button type="submit" className="btn" disabled={!ready || state === "busy" || sent} style={{ minHeight: 48 }}>
        {sent ? "인증 메일 보냄 · 메일함 확인" : state === "busy" ? "보내는 중" : state === "failed" ? "다시 가입" : "이메일로 가입"}
      </button>
      {sent && (
        <button type="button" className="btn ghost" disabled={state === "resending"} style={{ minHeight: 44 }}
          onClick={async () => {
            setState("resending");
            const r = await post("/api/auth/email/resend", { email, captcha: ts.take() });
            ts.reset();
            setMsg(r.ok ? "" : fixable(r)); setState("sent");
          }}>{state === "resending" ? "보내는 중" : "메일 다시 받기"}</button>
      )}
    </form>
  );
}

export function ForgotForm({ siteKey, expired }: { siteKey: string; expired: boolean }) {
  const ts = useTurnstile(siteKey);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState(expired ? "링크가 만료됐거나 다른 브라우저에서 열림 · 다시 받기" : "");
  const [state, setState] = useState<"" | "busy" | "failed" | "sent">("");
  return (
    <form className="email-auth" onSubmit={async (e) => {
      e.preventDefault();
      if (!email.includes("@") || state === "busy" || state === "sent") return;
      setState("busy"); setMsg("");
      const r = await post("/api/auth/email/recover", { email, captcha: ts.take() });
      ts.reset();
      if (r.ok) { setState("sent"); return; }
      setMsg(fixable(r)); setState(fixable(r) ? "" : "failed");
    }}>
      <Field label="가입한 이메일" type="email" autoComplete="email" value={email} maxLength={254} disabled={state === "sent"} onChange={(e) => { setEmail(e.target.value); setMsg(""); }} />
      <div ref={ts.box} className="ts" />
      {msg && <span className="err" role="alert">{msg}</span>}
      <button type="submit" className="btn" disabled={!email.includes("@") || state === "busy" || state === "sent"} style={{ minHeight: 48 }}>
        {state === "sent" ? "메일 보냄 · 이 브라우저에서 열기" : state === "busy" ? "보내는 중" : state === "failed" ? "다시 받기" : "재설정 메일 받기"}
      </button>
    </form>
  );
}

export function PasswordForm({ next }: { next: string }) {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState("");
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const mismatch = pw2.length > 0 && pw !== pw2;
  const ready = pw.length >= 8 && pw === pw2;
  return (
    <form className="email-auth" onSubmit={async (e) => {
      e.preventDefault();
      if (!ready || state === "busy") return;
      setState("busy"); setMsg("");
      const r = await post("/api/auth/password", { password: pw });
      if (r.ok) { router.replace(next); router.refresh(); return; }
      setMsg(fixable(r)); setState(fixable(r) ? "" : "failed");
    }}>
      <Field label="새 비밀번호 · 영문·숫자 섞어 8자 이상" type="password" autoComplete="new-password" value={pw} maxLength={72} onChange={(e) => { setPw(e.target.value); setMsg(""); }} />
      <Field label="새 비밀번호 확인" type="password" autoComplete="new-password" value={pw2} maxLength={72} onChange={(e) => setPw2(e.target.value)} />
      {mismatch && <span className="err" role="alert">비밀번호가 다름</span>}
      {msg && <span className="err" role="alert">{msg}</span>}
      <button type="submit" className="btn" disabled={!ready || state === "busy"} style={{ minHeight: 48 }}>
        {state === "busy" ? "바꾸는 중" : state === "failed" ? "다시 바꾸기" : "비밀번호 바꾸기"}
      </button>
    </form>
  );
}

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 가입 마지막 단계: 닉네임 + 필수 동의 3개. 셋 다 체크해야 버튼이 켜짐 (버튼 옆 안내 문구 없음).
const ITEMS = [
  { key: "terms", label: <><Link href="/terms" target="_blank">이용약관</Link> 동의 (필수)</> },
  { key: "privacy", label: <><Link href="/privacy" target="_blank">개인정보 수집·이용</Link> 동의 (필수)</> },
  { key: "age", label: <>만 14세 이상 (필수)</> },
] as const;
type Key = (typeof ITEMS)[number]["key"];

export default function NicknameForm({ next }: { next: string }) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [agree, setAgree] = useState<Record<Key, boolean>>({ terms: false, privacy: false, age: false });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const all = ITEMS.every((i) => agree[i.key]);
  return (
    <form
      className="box"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!all) return;
        setBusy(true); setMsg("");
        const res = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nickname: nick, agree }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        setBusy(false);
        if (res?.ok) { router.replace(next); router.refresh(); } else if (res && res.status < 500) setMsg(data.error || "");
      }}
    >
      <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>닉네임 · 한글·영문·숫자·_ 2~12자 · 못 바꿈
        <input className="input" value={nick} maxLength={12} onChange={(e) => setNick(e.target.value)} autoFocus />
      </label>
      <div className="agree">
        <label className="agree-all">
          <input type="checkbox" checked={all} onChange={(e) => setAgree({ terms: e.target.checked, privacy: e.target.checked, age: e.target.checked })} />
          <b>모두 동의</b>
        </label>
        {ITEMS.map((i) => (
          <label key={i.key}>
            <input type="checkbox" checked={agree[i.key]} onChange={(e) => setAgree({ ...agree, [i.key]: e.target.checked })} />
            <span>{i.label}</span>
          </label>
        ))}
      </div>
      <button type="submit" className="btn yellow" disabled={busy || !all || nick.trim().length < 2} style={{ minHeight: 48 }}>가입</button>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

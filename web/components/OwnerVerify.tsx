"use client";
// 앱 주인 인증 (내 프로젝트 글, 주소 있음일 때만 보임). 인증하면 서버가 점검한 등급이 글에 붙음.
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function OwnerVerify({ postId, verified }: { postId: number; verified: boolean }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [alarms, setAlarms] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const call = async (action: "start" | "check") => {
    setBusy(true); setErr(""); setAlarms([]);
    const res = await fetch(`/api/apps/${postId}/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (action === "check") router.refresh(); // 글자를 못 찾거나 경보면 서버가 카드를 내리므로 화면도 새로
    if (!res?.ok) { setErr(data.error || "실패"); return; }
    if (action === "start") setToken(data.token);
    else if (data.status === "alarm") setAlarms(data.alarms);
    else setToken("");
  };
  const meta = `<meta name="vibel-verify" content="${token}">`;
  return (
    <section className="ov" aria-label="주인 인증">
      {verified && !token ? (
        <button type="button" className="btn ghost" disabled={busy} onClick={() => call("check")}>{busy ? "점검 중" : "다시 점검"}</button>
      ) : !token ? (
        <button type="button" className="btn ghost" disabled={busy} onClick={() => call("start")}>주인 인증</button>
      ) : (
        <div className="ov-box">
          <div className="ov-t">첫 화면 &lt;head&gt; 안에</div>
          <code className="ov-code">{meta}</code>
          <button type="button" className="btn ghost ov-copy" onClick={async () => { try { await navigator.clipboard.writeText(meta); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 길게 눌러 복사 */ } }}>{copied ? "복사됨" : "복사"}</button>
          <div className="ov-t">또는 파일 /.well-known/vibel-verify.txt</div>
          <code className="ov-code">{token}</code>
          <button type="button" className="btn" disabled={busy} onClick={() => call("check")}>{busy ? "확인 중" : "확인"}</button>
        </div>
      )}
      {err && <span className="err" role="alert">{err}</span>}
      {alarms.length > 0 && (
        <div className="ov-alarm" role="alert">
          {alarms.map((a) => <b key={a}>{a}</b>)}
          <span>경보가 있어 등급 비공개</span>
        </div>
      )}
    </section>
  );
}

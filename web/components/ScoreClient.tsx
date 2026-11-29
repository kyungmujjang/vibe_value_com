"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import QuickResultView, { type QuickResult } from "@/components/QuickResult";
import { guessInput } from "@/lib/scoreInput";
import { CodeInputError, quickCode } from "@/lib/check/quick";

// 점검: 칸 하나에 배포 주소 또는 코드 (2026-11-29 사용자 결정 — 탭·안내 줄 없음)
function ScoreInner({ canShare }: { canShare: boolean }) {
  const sp = useSearchParams();
  const [text, setText] = useState(sp.get("url") ?? "");
  const [result, setResult] = useState<QuickResult | null>(null);
  const [target, setTarget] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const started = useRef(false);

  async function run(raw: string) {
    const input = guessInput(raw);
    if (!input) return;
    setErr(""); setResult(null);
    if (input.code !== undefined) {
      // 코드는 서버로 보내지 않고 이 브라우저에서 점검 (2026-11-29)
      setShareUrl(""); setTarget(input.filename);
      try { setResult(quickCode([[input.filename, input.code]]) as unknown as QuickResult); }
      catch (e) { setErr(e instanceof CodeInputError ? e.message : "점검 실패"); }
      return;
    }
    setLoading(true);
    setShareUrl(input.url || "");
    setTarget(input.url ? input.url.replace(/^https?:\/\//, "").replace(/\/$/, "") : input.filename);
    try {
      const res = await fetch("/api/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: input.url }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setErr(data.error || "점검 실패");
      else setResult(data as QuickResult);
    } catch {
      setErr("점검 실패");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const u = sp.get("url");
    if (u && !started.current) { started.current = true; run(u); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 720, margin: "0 auto" }}>
        <div className="boardHead"><h1>점검</h1></div>
        <form className="box" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); run(text); }}>
          <label htmlFor="in" className="sr">배포 주소 또는 코드</label>
          <textarea id="in" className="input qr-in" rows={text.includes("\n") ? 10 : 2} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={"배포 주소나 코드를 여기에 붙여넣기\n예) https://my-app.vercel.app"} spellCheck={false} />
          <button type="submit" className="btn yellow" disabled={loading || !text.trim()}>{loading ? "점검 중" : "점검"}</button>
          {err && <span className="err" role="alert">{err}</span>}
        </form>
        {result && <QuickResultView result={result} target={target} shareUrl={canShare && result.mode === "quick_url" ? shareUrl : ""} />}
      </main>
    </div>
  );
}

export default function ScoreClient({ canShare }: { canShare: boolean }) {
  return <Suspense fallback={null}><ScoreInner canShare={canShare} /></Suspense>;
}

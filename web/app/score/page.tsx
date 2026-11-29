"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import QuickResultView, { type QuickResult } from "@/components/QuickResult";

function ScoreInner() {
  const sp = useSearchParams();
  const [mode, setMode] = useState<"url" | "code">("url");
  const [url, setUrl] = useState(sp.get("url") ?? "");
  const [code, setCode] = useState("");
  const [filename, setFilename] = useState("main.py");
  const [result, setResult] = useState<QuickResult | null>(null);
  const [target, setTarget] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const started = useRef(false);

  async function run(body: { url?: string; code?: string; filename?: string }) {
    setLoading(true); setErr(""); setResult(null);
    setTarget(body.url ? body.url.replace(/^https?:\/\//, "").replace(/\/$/, "") : body.filename || "코드");
    try {
      const res = await fetch("/api/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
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
    if (u && !started.current) { started.current = true; run({ url: u }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 720, margin: "0 auto" }}>
        <div className="boardHead"><h1>점수 내기</h1><span className="small">가입 없이 · 하루 3번</span></div>
        <nav className="tabs" aria-label="입력 방식">
          <a href="#" className={mode === "url" ? "on" : ""} onClick={(e) => { e.preventDefault(); setMode("url"); }}>배포 주소</a>
          <a href="#" className={mode === "code" ? "on" : ""} onClick={(e) => { e.preventDefault(); setMode("code"); }}>코드 붙여넣기</a>
        </nav>
        <form
          className="box"
          style={{ marginTop: 10 }}
          onSubmit={(e) => { e.preventDefault(); run(mode === "url" ? { url } : { code, filename }); }}
        >
          {mode === "url" ? (
            <div className="inline">
              <label htmlFor="u" className="sr">배포 주소</label>
              <input id="u" className="input" placeholder="https://내-앱.vercel.app" value={url} onChange={(e) => setUrl(e.target.value)} />
              <button type="submit" className="btn yellow" disabled={loading}>{loading ? "점검 중" : "점검"}</button>
            </div>
          ) : (
            <>
              <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>파일 이름
                <input className="input" value={filename} maxLength={80} onChange={(e) => setFilename(e.target.value)} />
              </label>
              <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>코드
                <textarea className="input" rows={10} value={code} onChange={(e) => setCode(e.target.value)} style={{ fontFamily: "monospace", fontSize: 13 }} />
              </label>
              <button type="submit" className="btn yellow" disabled={loading}>{loading ? "점검 중" : "점검"}</button>
            </>
          )}
          <span className="small">코드 저장 안 함 · 키는 가린 값만 표시 · AI 안 씀</span>
          {err && <span className="err" role="alert">{err}</span>}
        </form>
        {result && <QuickResultView result={result} target={target} />}
      </main>
    </div>
  );
}

export default function ScorePage() {
  return <Suspense fallback={null}><ScoreInner /></Suspense>;
}

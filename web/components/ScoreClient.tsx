"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import QuickResultView, { type QuickResult } from "@/components/QuickResult";
import { guessInput } from "@/lib/scoreInput";
import { runCheck } from "@/lib/check/run";
import type { Job } from "@/lib/check/worker";

const TEXT_EXT = /\.(py|ipynb|js|mjs|cjs|jsx|ts|tsx|vue|svelte|html?|gs|json|toml|ya?ml|txt|md|env|sh|cfg|ini|lock)$|(^|\/)\.env[^/]*$|(^|\/)\.gitignore$/i;

// 점검: 칸 하나에 배포 주소 또는 코드 (2026-11-29 사용자 결정 — 탭·안내 줄 없음).
// 코드·파일·zip·폴더는 서버로 보내지 않고 이 브라우저의 일꾼(lib/check/worker.ts)이 점검. 배포 주소만 서버.
function ScoreInner({ canShare }: { canShare: boolean }) {
  const sp = useSearchParams();
  const [text, setText] = useState(sp.get("url") ?? "");
  const [result, setResult] = useState<QuickResult | null>(null);
  const [target, setTarget] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const started = useRef(false);
  const fileIn = useRef<HTMLInputElement>(null);
  const dirIn = useRef<HTMLInputElement>(null);
  const [canDir, setCanDir] = useState(false);
  useEffect(() => { setCanDir("webkitdirectory" in document.createElement("input") && !/iPad|iPhone|Android/i.test(navigator.userAgent)); }, []);

  async function local(job: Job, label: string) {
    setErr(""); setResult(null); setShareUrl(""); setTarget(label); setLoading(true);
    try { setResult((await runCheck(job)) as unknown as QuickResult); }
    catch (e) { setErr(e instanceof Error ? e.message : "점검 실패"); }
    finally { setLoading(false); }
  }

  async function pickFiles(list: FileList | File[] | null) {
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    const zip = files.find((f) => /\.zip$/i.test(f.name));
    if (zip) return local({ kind: "zip", buf: await zip.arrayBuffer() }, zip.name);
    const withPath = files.map((f) => ({ path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, file: f }));
    if (withPath.some((f) => f.path.includes("/"))) return local({ kind: "folder", files: withPath }, withPath[0].path.split("/")[0]);
    const texts = files.filter((f) => TEXT_EXT.test(f.name));
    if (!texts.length) { setErr("코드·글자 파일이나 zip만"); return; }
    const pairs: [string, string][] = await Promise.all(texts.map(async (f) => [f.name, await f.text()] as [string, string]));
    return local({ kind: "paste", files: pairs }, texts.length === 1 ? texts[0].name : `파일 ${texts.length}개`);
  }

  async function run(raw: string) {
    const input = guessInput(raw);
    if (!input) return;
    if (input.code !== undefined) return local({ kind: "paste", files: [[input.filename, input.code]] }, input.filename);
    setErr(""); setResult(null);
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
        <form className="box" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); run(text); }}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); pickFiles(e.dataTransfer.files); } }}>
          <label htmlFor="in" className="sr">배포 주소 또는 코드</label>
          <textarea id="in" className="input qr-in" rows={text.includes("\n") ? 10 : 2} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={"배포 주소나 코드를 여기에 붙여넣기\n예) https://my-app.vercel.app"} spellCheck={false} />
          <div className="qr-actions">
            <button type="button" className="btn ghost" disabled={loading} onClick={() => fileIn.current?.click()}>파일·zip</button>
            {canDir && <button type="button" className="btn ghost" disabled={loading} onClick={() => dirIn.current?.click()}>폴더</button>}
            <button type="submit" className="btn yellow" disabled={loading || !text.trim()}>{loading ? "점검 중" : "점검"}</button>
          </div>
          <input ref={fileIn} type="file" multiple className="sr" tabIndex={-1} aria-hidden="true" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
          <input ref={dirIn} type="file" className="sr" tabIndex={-1} aria-hidden="true" {...({ webkitdirectory: "" } as object)} onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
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

"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import QuickResultView, { withMobile, type QuickResult, type Shot } from "@/components/QuickResult";
import { guessInput } from "@/lib/scoreInput";
import { runCheck } from "@/lib/check/run";
import type { Job } from "@/lib/check/worker";

const TEXT_EXT = /\.(py|ipynb|js|mjs|cjs|jsx|ts|tsx|vue|svelte|html?|gs|json|toml|ya?ml|txt|md|env|sh|cfg|ini|lock)$|(^|\/)\.env[^/]*$|(^|\/)\.gitignore$/i;

// 평가: 칸 하나에 배포 주소 또는 코드 (2026-11-29 사용자 결정 — 탭·안내 줄 없음).
// 코드·파일·zip·폴더는 서버로 보내지 않고 이 브라우저의 일꾼(lib/check/worker.ts)이 평가. 배포 주소만 서버.
function ScoreInner({ canShare }: { canShare: boolean }) {
  const sp = useSearchParams();
  const [text, setText] = useState(sp.get("url") ?? "");
  const [result, setResult] = useState<QuickResult | null>(null);
  const [target, setTarget] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  // 결과를 받은 입력 그대로면 위 버튼이 "다시 받기" (2026-12-01 사용자 결정: 아래 따로 두지 않음). 글을 고치면 다시 "성적표 받기"
  const [ranText, setRanText] = useState<string | null>(null);
  // 배포 주소면 첫 화면 사진을 따로 받아 카드에 채움 (2026-12-01 사용자 결정). 못 받으면 사진 자리 없이.
  const [shot, setShot] = useState<Shot | null>(null);
  const shotSeq = useRef(0);
  function loadShot(url: string | null) {
    const seq = ++shotSeq.current;
    setShot((old) => { if (old?.state === "ok") URL.revokeObjectURL(old.src); return url ? { state: "loading" } : null; });
    if (!url) return;
    fetch("/api/shot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) })
      .then(async (r) => {
        if (!r.ok || !/^image\//.test(r.headers.get("content-type") || "")) return null;
        const w = Number(r.headers.get("x-doc-width"));
        return { blob: await r.blob(), width: r.headers.has("x-doc-width") && Number.isFinite(w) ? w : null };
      })
      .catch(() => null)
      .then((x) => { if (seq !== shotSeq.current) return; setShot(x ? { state: "ok", src: URL.createObjectURL(x.blob), blob: x.blob, width: x.width } : { state: "none" }); });
  }
  // 서버 쪽 실패(입력으로 못 고치는 것)는 글자 없이 버튼만 "다시 받기"로 (버튼 옆 결과 문구 금지 규칙, 2026-11-30)
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  const fileIn = useRef<HTMLInputElement>(null);
  const inRef = useRef<HTMLTextAreaElement>(null);
  const dirIn = useRef<HTMLInputElement>(null);
  const [canDir, setCanDir] = useState(false);
  useEffect(() => { setCanDir("webkitdirectory" in document.createElement("input") && !/iPad|iPhone|Android/i.test(navigator.userAgent)); }, []);

  async function local(job: Job, label: string) {
    setErr(""); setFailed(false); setResult(null); setShareUrl(""); setTarget(label); setLoading(true); loadShot(null);
    try { setResult((await runCheck(job)) as unknown as QuickResult); }
    catch (e) { const m = e instanceof Error ? e.message : ""; if (m && m !== "채점 실패") setErr(m); else setFailed(true); }
    finally { setLoading(false); }
  }

  async function pickFiles(list: FileList | File[] | null) {
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    setRanText(null);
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
    if (input.error) { setResult(null); setFailed(false); setErr(input.error); return; }
    setRanText(raw);
    // 파일 이름은 언어 짐작용(점검기에 넘김)일 뿐 — 화면 제목은 사실대로 "붙여넣은 코드" (2026-11-30)
    if (input.code !== undefined) return local({ kind: "paste", files: [[input.filename, input.code]] }, "붙여넣은 코드");
    setErr(""); setFailed(false); setResult(null);
    setLoading(true);
    setShareUrl(input.url || "");
    loadShot(input.url || null);
    setTarget(input.url ? input.url.replace(/^https?:\/\//, "").replace(/\/$/, "") : input.filename);
    try {
      const res = await fetch("/api/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: input.url }) });
      const data = await res.json().catch(() => ({}));
      // 사용자가 입력을 고치거나 알아야 하는 것만 글자로: 주소 형식·길이(400·413), 하루 횟수 너무 많음(429 "너무 많음"). 나머지는 "다시 받기".
      const userFixable = res.status === 400 || res.status === 413 || (res.status === 429 && /너무 많음/.test(data.error || ""));
      if (!res.ok) { if (userFixable && data.error) setErr(data.error); else setFailed(true); }
      else setResult(data as QuickResult);
    } catch {
      setFailed(true);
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
        <div className="boardHead"><h1>성적표</h1></div>
        <form className="box" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); if (!loading) run(text); }}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); pickFiles(e.dataTransfer.files); } }}>
          <label htmlFor="in" className="sr">배포 주소 또는 코드</label>
          <textarea id="in" ref={inRef} className="input qr-in" rows={text.includes("\n") ? 10 : 2} value={text} onChange={(e) => { setText(e.target.value); setErr(""); setFailed(false); }}
            placeholder={"배포 주소·코드 붙여넣기\n또는 zip·파일 끌어다 놓기"} spellCheck={false} />
          {err && <span className="err" role="alert">{err}</span>}
          <div className="qr-actions">
            <button type="button" className="btn ghost" disabled={loading} onClick={() => fileIn.current?.click()}>zip·파일 올리기</button>
            {canDir && <button type="button" className="btn ghost" disabled={loading} onClick={() => dirIn.current?.click()}>폴더</button>}
            {/* 채점 중에도 검정 그대로 + 버튼 안 움직임(꺼진 버튼과 구분, 2026-11-30). 누르기만 막음 */}
            <button type="submit" className={`btn primary${loading ? " busy" : ""}`} disabled={!text.trim()} aria-busy={loading} aria-disabled={loading}>{loading ? "채점 중" : failed || (result && ranText === text) ? "다시 받기" : "성적표 받기"}</button>
          </div>
          <input ref={fileIn} type="file" multiple className="sr" tabIndex={-1} aria-hidden="true" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
          <input ref={dirIn} type="file" className="sr" tabIndex={-1} aria-hidden="true" {...({ webkitdirectory: "" } as object)} onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
        </form>
        <div aria-live="polite">
        {result && result.mode === "quick_url" && shot && shot.state !== "none" && (
          // 첫 화면 사진은 성적표 카드 밖, 위에 따로 (2026-12-01 사용자: 카드 안이면 공유할 때 잘림)
          <figure className="qr-shotbox">
            {shot.state === "loading"
              ? <div className="qr-shot qr-shot-wait" role="img" aria-label="첫 화면 불러오는 중" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img className="qr-shot" src={shot.src} alt={`${target} 첫 화면`} />}
          </figure>
        )}
        {result && <QuickResultView result={withMobile(result, shot)} target={target} canShare={canShare} shareUrl={result.mode === "quick_url" ? shareUrl : ""} shot={result.mode === "quick_url" ? shot : null}
 />}
        {result && <p className="qr-disclaim">문제를 찾지 못했다고 해서 안전이 보장되는 것은 아닙니다.</p>}
        </div>
      </main>
    </div>
  );
}

export default function ScoreClient({ canShare }: { canShare: boolean }) {
  return <Suspense fallback={null}><ScoreInner canShare={canShare} /></Suspense>;
}

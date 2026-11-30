"use client";
// 앱 등록 양식. 그림은 브라우저에서 먼저 줄여 보냄(요청 상한 4MB) → 서버가 다시 그려 저장.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { takeShot } from "@/lib/shotHandoff";
import { APP_LIMITS, CATEGORIES } from "@/lib/app";

type Pic = { blob: Blob; url: string };

/** 그림을 긴 변 max로 줄여 webp(안 되면 jpeg·png)로. 못 읽으면 null. */
async function shrink(file: File, max: number, square: boolean): Promise<Pic | null> {
  if (!/^image\/(png|jpe?g|webp|heic|heif)$/i.test(file.type) || file.size > 30_000_000) return null;
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); } catch { return null; }
  let { width: w, height: h } = bmp;
  let sx = 0, sy = 0, sw = w, sh = h;
  if (square) { const s = Math.min(w, h); sx = (w - s) / 2; sy = (h - s) / 2; sw = sh = s; w = h = s; }
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d")!.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
  bmp.close();
  const tryType = (t: string, q?: number) => new Promise<Blob | null>((r) => c.toBlob(r, t, q));
  let blob = await tryType("image/webp", 0.85);
  if (!blob || blob.type !== "image/webp") blob = await tryType(square ? "image/png" : "image/jpeg", 0.85);
  if (!blob || blob.size > APP_LIMITS.fileBytes) return null;
  return { blob, url: URL.createObjectURL(blob) };
}

export type AppEdit = {
  id: number; name: string; tagline: string; category: string; url: string; body: string;
  icon: { path: string; url: string } | null; shots: { path: string; url: string }[];
};

export default function AppForm({ initialUrl = "", edit }: { initialUrl?: string; edit?: AppEdit }) {
  const router = useRouter();
  const [name, setName] = useState(edit?.name ?? "");
  const [tagline, setTagline] = useState(edit?.tagline ?? "");
  const [category, setCategory] = useState(edit?.category ?? "");
  const [url, setUrl] = useState(edit?.url ?? initialUrl);
  const [body, setBody] = useState(edit?.body ?? "");
  const [icon, setIcon] = useState<Pic | null>(null);
  const [shots, setShots] = useState<Pic[]>([]);
  const [oldIcon, setOldIcon] = useState(edit?.icon ?? null);
  const [oldShots, setOldShots] = useState(edit?.shots ?? []);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // 성적표에서 "프로젝트에 올리기"로 왔으면 첫 화면 사진을 사진 칸에 미리 넣음 (2026-12-01 사용자 결정, 빼기 가능)
  useEffect(() => {
    if (edit) return;
    takeShot().then(async (b) => { if (!b) return; const p = await shrink(new File([b], "first-screen.jpg", { type: "image/jpeg" }), 1280, false); if (p) setShots((s) => (s.length ? s : [p])); });
  }, [edit]);
  const [tried, setTried] = useState(false); // 등록을 한 번 눌렀으면 빈 필수 칸을 빨갛게 (2026-11-30 사용자)

  async function pickIcon(f: FileList | null) {
    if (!f?.[0]) return;
    const p = await shrink(f[0], 512, true);
    if (p) { setIcon(p); setMsg(""); } else setMsg("PNG·JPG·WebP 그림만");
  }
  async function pickShots(f: FileList | null) {
    if (!f) return;
    const room = APP_LIMITS.shots - shots.length - oldShots.length;
    const out: Pic[] = [];
    for (const file of Array.from(f).slice(0, room)) {
      const p = await shrink(file, 1280, false);
      if (!p) { setMsg("PNG·JPG·WebP 그림만"); continue; }
      out.push(p);
    }
    if (out.length) setShots((s) => [...s, ...out]);
  }

  const miss = { name: !name.trim(), tagline: !tagline.trim(), category: !category, body: !body.trim(), shots: shots.length + oldShots.length === 0 }; // 사진 1장 이상 필수 (2026-11-30)
  const need = (k: keyof typeof miss) => tried && miss[k];
  const ph = (k: keyof typeof miss, label: string) => (need(k) ? "입력 필수" : label);

  return (
    <form
      className="box app-form"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        if (Object.values(miss).some(Boolean)) { setTried(true); return; }
        setBusy(true); setMsg("");
        const fd = new FormData();
        fd.set("name", name); fd.set("tagline", tagline); fd.set("category", category); fd.set("url", url); fd.set("body", body);
        if (icon) fd.set("icon", icon.blob, "icon");
        shots.forEach((s, i) => fd.append("shots", s.blob, `s${i}`));
        if (edit) { fd.set("keepIcon", oldIcon && !icon ? "1" : "0"); fd.set("keepShots", JSON.stringify(oldShots.map((s) => s.path))); }
        const res = await fetch(edit ? `/api/apps/${edit.id}` : "/api/apps", { method: edit ? "PATCH" : "POST", body: fd }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        setBusy(false);
        if (res?.ok && data.id) { router.push(`/p/${data.id}`); router.refresh(); } else setMsg(data.error || "저장 실패");
      }}
    >
      <label htmlFor="an" className="sr">제목</label>
      <input id="an" className={`input${need("name") ? " need" : ""}`} placeholder={ph("name", "제목 (프로젝트 이름)")} maxLength={APP_LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="at" className="sr">한 줄 소개</label>
      <input id="at" className={`input${need("tagline") ? " need" : ""}`} placeholder={ph("tagline", "한 줄 소개")} maxLength={APP_LIMITS.tagline} value={tagline} onChange={(e) => setTagline(e.target.value)} />
      <label htmlFor="ab" className="sr">설명</label>
      <textarea id="ab" className={`input${need("body") ? " need" : ""}`} rows={12} placeholder={ph("body", "본문 — 무엇을 만들었나, 어떻게 만들었나")} maxLength={APP_LIMITS.body} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className={`cats${need("category") ? " need" : ""}`} role="radiogroup" aria-label="카테고리" aria-invalid={need("category") || undefined}>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={category === c} className={category === c ? "on" : ""} onClick={() => setCategory(c)}>{c}</button>
        ))}
        {need("category") && <span className="need-t">카테고리 선택 필수</span>}
      </div>
      <label htmlFor="au" className="sr">주소</label>
      <input id="au" className="input" placeholder="주소 (https://…, 선택)" maxLength={APP_LIMITS.url} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
      <div className="app-shots">
        <label className="app-shot app-pick-icon" aria-label="아이콘">
          {icon || oldIcon
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={(icon ?? oldIcon)!.url} alt="" />
            : <span>아이콘<br />선택</span>}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr" onChange={(e) => pickIcon(e.target.files)} />
        </label>
        {oldShots.map((s, i) => (
          <span key={s.path} className="app-shot">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.url} alt={`사진 ${i + 1}`} />
            <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => setOldShots((all) => all.filter((x) => x !== s))}>×</button>
          </span>
        ))}
        {shots.map((s, i) => (
          <span key={s.url} className="app-shot">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.url} alt={`사진 ${i + 1}`} />
            <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => setShots((all) => all.filter((x) => x !== s))}>×</button>
          </span>
        ))}
        {shots.length + oldShots.length < APP_LIMITS.shots && (
          <label className={`app-shot app-shot-add${need("shots") ? " need" : ""}`}>
            <span>{need("shots") ? "사진 필수" : `사진 ${shots.length + oldShots.length}/${APP_LIMITS.shots}`}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr" onChange={(e) => { pickShots(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button type="submit" className="btn" disabled={busy} style={{ minHeight: 44 }}>{busy ? (edit ? "수정 중" : "올리는 중") : edit ? "수정" : "올리기"}</button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

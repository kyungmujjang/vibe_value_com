// 앱 등록 저장 (서버 전용). 사진은 서버가 **다시 그려서** webp로 저장: 위치 정보(EXIF·GPS) 등 붙은 정보가 모두 사라지고,
// 그림으로 위장한 다른 파일은 여기서 걸러짐. 받는 형식은 PNG·JPEG·WebP(첫 바이트로 확인), SVG·GIF는 안 받음.
import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { APP_LIMITS, sniffImage, type AppInput } from "./app";
import { compact, MAX_POST_IMAGES } from "./postImages.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const BUCKET = "app-images";
const MAX_PIXELS = 40_000_000; // 압축 폭탄(작은 파일·거대한 그림) 막기

const auth = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });

/** 그림 한 장 → 다시 그린 webp. 형식이 아니거나 깨졌으면 null. */
export async function reencode(buf: Uint8Array, kind: "icon" | "shot"): Promise<Buffer | null> {
  if (!sniffImage(buf)) return null;
  try {
    const img = sharp(buf, { limitInputPixels: MAX_PIXELS, failOn: "error", animated: false }).rotate(); // 회전 정보만 반영하고 메타데이터는 버림
    const out = kind === "icon"
      ? img.resize(256, 256, { fit: "cover" }).webp({ quality: 85 })
      : img.resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 });
    const b = await out.toBuffer();
    return b.length <= 1_048_576 ? b : null;
  } catch {
    return null;
  }
}

async function upload(path: string, body: Buffer): Promise<boolean> {
  const res = await fetch(`${URL_}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST", headers: { ...auth(), "Content-Type": "image/webp", "x-upsert": "false", "Cache-Control": "max-age=31536000" },
    body: new Uint8Array(body), cache: "no-store",
  });
  return res.ok;
}

async function removeImages(paths: string[]): Promise<void> {
  if (!paths.length) return;
  await fetch(`${URL_}/storage/v1/object/${BUCKET}`, {
    method: "DELETE", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: paths }), cache: "no-store",
  }).catch(() => undefined);
}

async function rest(method: string, path: string, body?: unknown, prefer = "return=minimal"): Promise<Response> {
  return fetch(`${URL_}/rest/v1/${path}`, {
    method, headers: { ...auth(), "Content-Type": "application/json", Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
  });
}

/** 본인 글 완전 삭제 (2026-11-29, 처리방침 "글이 지워질 때 사진도 함께"). 앱 글이면 사진부터 지움.
 *  글쓴이 조건을 DB 삭제 조건에 같이 넣어, 남의 글이면 한 줄도 안 지워짐. 댓글·추천·앱 정보는 DB가 같이 지움(on delete cascade). */
export async function deleteOwnPost(id: number, authorId: string): Promise<boolean> {
  return deletePostWhere(id, `author_id=eq.${authorId}`);
}

/** 운영자가 숨긴 글 완전 삭제 (2026-12-01): 숨긴(deleted_at 있음) 글만, 사진·댓글·추천·등급 카드까지. */
export async function purgeHiddenPost(id: number): Promise<boolean> {
  return deletePostWhere(id, "deleted_at=not.is.null");
}

async function deletePostWhere(id: number, cond: string): Promise<boolean> {
  if (!URL_ || !SECRET) return false;
  const own = await rest("GET", `posts?select=id,head,score_card_id,images&id=eq.${id}&${cond}`, undefined, "return=representation");
  const rows = own.ok ? ((await own.json()) as { id: number; head: string; score_card_id: string | null; images: string[] | null }[]) : [];
  if (!rows.length) return false;
  if (rows[0].images?.length) await removeImages(rows[0].images); // 일반 글 사진 (2026-12-01)
  if (rows[0].head === "앱") {
    const a = await rest("GET", `apps?select=icon,shots&post_id=eq.${id}`, undefined, "return=representation");
    const app = a.ok ? ((await a.json()) as { icon: string | null; shots: string[] }[])[0] : undefined;
    if (app) await removeImages([...(app.icon ? [app.icon] : []), ...(app.shots || [])]);
  }
  const del = await rest("DELETE", `posts?id=eq.${id}&${cond}`, undefined, "return=representation");
  const ok = del.ok && ((await del.json()) as unknown[]).length === 1;
  // 글에 붙었던 등급 카드도 지움 (score_cards는 공개 읽기라 글이 없어도 호스트·등급이 남으면 안 됨)
  if (ok && rows[0].score_card_id) await rest("DELETE", `score_cards?id=eq.${rows[0].score_card_id}`);
  return ok;
}

export async function appsToday(authorId: string): Promise<number> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const res = await fetch(
    `${URL_}/rest/v1/posts?select=id&author_id=eq.${authorId}&head=eq.${encodeURIComponent("앱")}&created_at=gte.${encodeURIComponent(since)}`,
    { headers: { ...auth(), Prefer: "count=exact", Range: "0-0" }, cache: "no-store" },
  );
  return Number((res.headers.get("content-range") || "").split("/")[1] || 0);
}

export type SaveResult = { id: number } | { error: "image" | "save" };

/** 그림 저장 → 글 → 앱 정보 순서. 중간에 실패하면 앞에서 만든 것을 지움. */
export async function saveApp(authorId: string, v: AppInput, icon: Uint8Array | null, shots: Uint8Array[]): Promise<SaveResult> {
  if (!URL_ || !SECRET) return { error: "save" };
  const dir = randomBytes(12).toString("hex");
  const made: string[] = [];
  const iconW = icon ? await reencode(icon, "icon") : null;
  if (icon && !iconW) return { error: "image" };
  const shotW: Buffer[] = [];
  for (const s of shots.slice(0, APP_LIMITS.shots)) {
    const w = await reencode(s, "shot");
    if (!w) return { error: "image" };
    shotW.push(w);
  }
  let iconPath: string | null = null;
  if (iconW) {
    iconPath = `${dir}/icon.webp`;
    if (!(await upload(iconPath, iconW))) return { error: "save" };
    made.push(iconPath);
  }
  const shotPaths: string[] = [];
  for (let i = 0; i < shotW.length; i++) {
    const p = `${dir}/s${i + 1}.webp`;
    if (!(await upload(p, shotW[i]))) { await removeImages(made); return { error: "save" }; }
    made.push(p); shotPaths.push(p);
  }
  const postRes = await rest("POST", "posts", { author_id: authorId, head: "앱", title: v.name, body: v.body }, "return=representation");
  const id = postRes.ok ? ((await postRes.json()) as { id: number }[])[0]?.id : undefined;
  if (!id) { await removeImages(made); return { error: "save" }; }
  const appRes = await rest("POST", "apps", { post_id: id, category: v.category, tagline: v.tagline, url: v.url, icon: iconPath, shots: shotPaths });
  if (!appRes.ok) {
    await rest("DELETE", `posts?id=eq.${id}`);
    await removeImages(made);
    return { error: "save" };
  }
  return { id };
}

/** 앱 글 수정 (2026-11-29). 글쓴이·올린 뒤 30분 안 조건을 DB 조건에 같이 넣음.
 *  사진: keepIcon·keepShots = 남길 기존 사진(지금 앱의 것만 인정), newIcon·newShots = 새로 올린 것 → 합쳐 최대 5장, 빠진 옛 사진은 저장소에서 지움. */
export async function updateApp(id: number, authorId: string, v: AppInput,
  keep: { icon: boolean; shots: string[] }, newIcon: Uint8Array | null, newShots: Uint8Array[]): Promise<SaveResult | { error: "forbidden" }> {
  if (!URL_ || !SECRET) return { error: "save" };
  const since = new Date(Date.now() - 30 * 60_000).toISOString(); // lib/post.ts EDIT_SAVE_MS
  const own = await rest("GET", `posts?select=id&id=eq.${id}&author_id=eq.${authorId}&head=eq.${encodeURIComponent("앱")}&created_at=gte.${encodeURIComponent(since)}`, undefined, "return=representation");
  if (!own.ok || !((await own.json()) as unknown[]).length) return { error: "forbidden" };
  const a = await rest("GET", `apps?select=icon,shots&post_id=eq.${id}`, undefined, "return=representation");
  const cur = a.ok ? ((await a.json()) as { icon: string | null; shots: string[] }[])[0] : undefined;
  if (!cur) return { error: "forbidden" };
  const keepShots = keep.shots.filter((p) => cur.shots.includes(p));
  if (keepShots.length + newShots.length > APP_LIMITS.shots) return { error: "image" };
  const iconW = newIcon ? await reencode(newIcon, "icon") : null;
  if (newIcon && !iconW) return { error: "image" };
  const shotW: Buffer[] = [];
  for (const s of newShots) { const w = await reencode(s, "shot"); if (!w) return { error: "image" }; shotW.push(w); }
  const dir = randomBytes(12).toString("hex");
  const made: string[] = [];
  let icon = keep.icon ? cur.icon : null;
  if (iconW) { const p = `${dir}/icon.webp`; if (!(await upload(p, iconW))) return { error: "save" }; made.push(p); icon = p; }
  const shots = [...keepShots];
  for (let i = 0; i < shotW.length; i++) {
    const p = `${dir}/s${i + 1}.webp`;
    if (!(await upload(p, shotW[i]))) { await removeImages(made); return { error: "save" }; }
    made.push(p); shots.push(p);
  }
  const pr = await rest("PATCH", `posts?id=eq.${id}&author_id=eq.${authorId}`, { title: v.name, body: v.body, edited_at: new Date().toISOString() });
  const ar = pr.ok ? await rest("PATCH", `apps?post_id=eq.${id}`, { category: v.category, tagline: v.tagline, url: v.url, icon, shots, link_checked_at: null }) : pr;
  if (!ar.ok) { await removeImages(made); return { error: "save" }; }
  const gone = [...(cur.icon && cur.icon !== icon ? [cur.icon] : []), ...cur.shots.filter((p) => !shots.includes(p))];
  await removeImages(gone);
  return { id };
}

export const POST_IMAGES = MAX_POST_IMAGES; // 일반 글 사진 최대 장수 (2026-12-01 사용자: 모든 글에 사진, 본문 중간 "[사진 N]" 자리에)

/** 일반 글 + 사진 저장 (2026-12-01). 본문의 "[사진 N]" 중 실제로 쓴 사진만 나온 순서대로 다시 매겨 저장(안 쓴 사진은 안 올림).
 *  사진을 먼저 다시 그려 올리고 글에 경로를 넣음, 글 저장이 실패하면 사진을 지움. */
export async function savePost(authorId: string, p0: { head: string; title: string; body: string }, images0: Uint8Array[]): Promise<SaveResult> {
  if (!URL_ || !SECRET) return { error: "save" };
  const c = compact(p0.body, images0.map((_, i) => i + 1));
  const p = { ...p0, body: c.body };
  const images = c.order.map((n) => images0[n - 1]);
  const re: Buffer[] = [];
  for (const im of images.slice(0, POST_IMAGES)) { const w = await reencode(im, "shot"); if (!w) return { error: "image" }; re.push(w); }
  const dir = `p-${randomBytes(12).toString("hex")}`;
  const made: string[] = [];
  for (let i = 0; i < re.length; i++) {
    const path = `${dir}/s${i + 1}.webp`;
    if (!(await upload(path, re[i]))) { await removeImages(made); return { error: "save" }; }
    made.push(path);
  }
  const res = await rest("POST", "posts", { author_id: authorId, head: p.head, title: p.title, body: p.body, images: made }, "return=representation");
  const id = res.ok ? ((await res.json()) as { id: number }[])[0]?.id : undefined;
  if (!id) { await removeImages(made); return { error: "save" }; }
  return { id };
}

// 그림을 브라우저에서 먼저 줄임 (프로젝트·일반 글 사진 공용, 요청 상한 4MB). 서버가 다시 그려 저장(lib/appStore.ts reencode).
import { APP_LIMITS } from "./app";

export type Pic = { blob: Blob; url: string };

/** 그림을 긴 변 max로 줄여 webp(안 되면 jpeg·png)로. 못 읽으면 null. */
export async function shrink(file: File, max: number, square: boolean): Promise<Pic | null> {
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

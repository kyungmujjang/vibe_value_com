// 첫 화면 배너 1번 (2026-12-02): site_notice 한 줄의 banner_first 칸. 서버 전용, secret 키로만.
// 알림 띠와 따로 읽음 — 칸이 아직 없어도(SQL 전) 알림 띠는 그대로, 배너는 기본 순서.
import "server-only";
import { isBannerKey, type BannerKey } from "./bannerText.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const auth = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });

export async function bannerFirst(revalidate = 60): Promise<BannerKey> {
  if (!URL_ || !SECRET) return "A";
  try {
    const res = await fetch(`${URL_}/rest/v1/site_notice?select=banner_first&id=eq.1`, {
      headers: auth(), ...(revalidate ? { next: { revalidate, tags: ["site-banner"] } } : { cache: "no-store" as const }),
    });
    if (!res.ok) return "A";
    const v = ((await res.json()) as { banner_first?: string }[])[0]?.banner_first;
    return isBannerKey(v) ? v : "A";
  } catch {
    return "A";
  }
}

export async function saveBannerFirst(first: BannerKey): Promise<boolean> {
  if (!URL_ || !SECRET) return false;
  const res = await fetch(`${URL_}/rest/v1/site_notice?id=eq.1`, {
    method: "PATCH", headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ banner_first: first }), cache: "no-store",
  }).catch(() => null);
  return !!res?.ok;
}

// 사이트 알림 띠 (2026-12-02 사용자: 사고·점검·서비스 종료를 모든 회원에게). 서버 전용, secret 키로만 읽고 씀.
// 모든 화면이 부르므로 1분 캐시 (끄거나 바꾸면 최대 1분 뒤 반영).
import "server-only";
export { NOTICE_MAX, checkNotice } from "./noticeText.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const auth = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });

export type Notice = { text: string; link: string | null; enabled: boolean };

/** 켜진 알림 (없거나 꺼져 있거나 못 읽으면 null). */
export async function activeNotice(): Promise<Notice | null> {
  const n = await readNotice(60);
  return n && n.enabled && n.text.trim() ? n : null;
}

export async function readNotice(revalidate = 0): Promise<Notice | null> {
  if (!URL_ || !SECRET) return null;
  try {
    const res = await fetch(`${URL_}/rest/v1/site_notice?select=text,link,enabled&id=eq.1`, {
      headers: auth(), ...(revalidate ? { next: { revalidate, tags: ["site-notice"] } } : { cache: "no-store" as const }),
    });
    if (!res.ok) return null;
    return ((await res.json()) as Notice[])[0] ?? null;
  } catch {
    return null;
  }
}

export async function saveNotice(n: { text: string; link: string | null; enabled: boolean }): Promise<boolean> {
  if (!URL_ || !SECRET) return false;
  const res = await fetch(`${URL_}/rest/v1/site_notice?on_conflict=id`, {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: 1, ...n, updated_at: new Date().toISOString() }), cache: "no-store",
  }).catch(() => null);
  return !!res?.ok;
}

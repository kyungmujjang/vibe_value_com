// 회원 이용 정지 (2026-12-02 사용자). 서버 전용, secret 키. 정지 중이면 글·댓글·추천·신고·닉네임 바꾸기를 막음.
import "server-only";
import { NextResponse } from "next/server";
import { banUntil, banUntilLabel, type BanPeriod, type BanReason } from "./banText.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const auth = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });
const okId = (id: string) => /^[0-9a-f-]{36}$/.test(id);

export type Ban = { id: number; until: string | null; reason: string };

/** 지금 정지 중이면 그 기록 (가장 최근 것), 아니면 null. DB에 못 닿으면 null(막지 않음 — 글쓰기 자체도 DB가 필요해 어차피 실패함). */
export async function activeBan(userId: string): Promise<Ban | null> {
  if (!URL_ || !SECRET || !okId(userId)) return null;
  const now = encodeURIComponent(new Date().toISOString());
  try {
    const res = await fetch(`${URL_}/rest/v1/bans?select=id,until,reason&user_id=eq.${userId}&lifted_at=is.null&or=(until.is.null,until.gt.${now})&order=created_at.desc&limit=1`,
      { headers: auth(), cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as Ban[])[0] ?? null;
  } catch {
    return null;
  }
}

/** 쓰기 API 맨 앞에서: 정지 중이면 403 응답, 아니면 null. */
export async function banBlock(userId: string | null | undefined): Promise<NextResponse | null> {
  if (!userId) return null;
  const b = await activeBan(userId);
  return b ? NextResponse.json({ error: `이용 정지 · ${banUntilLabel(b.until)}` }, { status: 403 }) : null;
}

export async function banUser(userId: string, period: BanPeriod, reason: BanReason, by: string): Promise<boolean> {
  if (!URL_ || !SECRET || !okId(userId)) return false;
  const res = await fetch(`${URL_}/rest/v1/bans`, {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ user_id: userId, until: banUntil(period), reason, created_by: by.slice(0, 40) }), cache: "no-store",
  }).catch(() => null);
  return !!res?.ok;
}

export async function liftBan(id: number): Promise<boolean> {
  if (!URL_ || !SECRET || !Number.isSafeInteger(id)) return false;
  const res = await fetch(`${URL_}/rest/v1/bans?id=eq.${id}&lifted_at=is.null`, {
    method: "PATCH", headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ lifted_at: new Date().toISOString() }), cache: "no-store",
  }).catch(() => null);
  return !!res?.ok && ((await res.json()) as unknown[]).length === 1;
}

export type ActiveBanRow = Ban & { user_id: string; created_at: string; created_by: string | null; user: { nickname: string } | null; email?: string | null };

/** 운영 화면: 정지 중인 회원 (최근 정지 순). 영구 정지는 알림 메일을 보낼 이메일도 같이(운영자만 봄, 약관 제6조). */
export async function listActiveBans(): Promise<ActiveBanRow[]> {
  if (!URL_ || !SECRET) throw new Error("서버 설정 없음");
  const now = encodeURIComponent(new Date().toISOString());
  const res = await fetch(`${URL_}/rest/v1/bans?select=id,user_id,until,reason,created_at,created_by,user:profiles(nickname)&lifted_at=is.null&or=(until.is.null,until.gt.${now})&order=created_at.desc&limit=200`,
    { headers: auth(), cache: "no-store" });
  if (!res.ok) throw new Error(`읽기 실패 ${res.status}`);
  const rows = (await res.json()) as ActiveBanRow[];
  await Promise.all(rows.filter((r) => !r.until).map(async (r) => { r.email = await userEmail(r.user_id); }));
  return rows;
}

async function userEmail(id: string): Promise<string | null> {
  try {
    const res = await fetch(`${URL_}/auth/v1/admin/users/${id}`, { headers: auth(), cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as { email?: string }).email ?? null;
  } catch {
    return null;
  }
}

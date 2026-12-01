// 회원 이용 정지 (2026-12-02 사용자). 서버 전용, secret 키. 정지 중이면 글·댓글·추천·신고·닉네임 바꾸기를 막음.
import "server-only";
import { cache } from "react";
import { currentUser } from "./auth";
import { NextResponse } from "next/server";
import { banUntil, banUntilLabel, type BanPeriod, type BanReason } from "./banText.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const auth = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });
const okId = (id: string) => /^[0-9a-f-]{36}$/.test(id);

export type Ban = { id: number; until: string | null; reason: string };

/** 지금 정지 중이면 그 기록 (가장 최근 것), 아니면 null. DB에 못 닿으면 null(막지 않음 — 글쓰기 자체도 DB가 필요해 어차피 실패함). */
export async function activeBan(userId: string): Promise<Ban | null> {
  if (!okId(userId)) return null;
  return findBan(`user_id=eq.${userId}`);
}

/** 손님(비회원) 정지: IP 해시로 (2026-12-02 사용자). */
export async function activeIpBan(ipHash: string): Promise<Ban | null> {
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(ipHash)) return null;
  return findBan(`ip_hash=eq.${ipHash}`);
}

/** 지금 화면을 보는 회원의 정지 (요청마다 한 번만 확인 — 머리글 띠·글쓰기 단추·댓글 입력칸이 같이 씀). */
export const myBan = cache(async (): Promise<Ban | null> => {
  const me = await currentUser();
  return me?.nickname ? activeBan(me.id) : null;
});

async function findBan(cond: string): Promise<Ban | null> {
  if (!URL_ || !SECRET) return null;
  const now = encodeURIComponent(new Date().toISOString());
  try {
    const res = await fetch(`${URL_}/rest/v1/bans?select=id,until,reason&${cond}&lifted_at=is.null&or=(until.is.null,until.gt.${now})&order=created_at.desc&limit=1`,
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

/** 손님 쓰기 API(댓글·추천·신고)에서: 그 IP 해시가 정지 중이면 403. */
export async function banBlockIp(ipHash: string): Promise<NextResponse | null> {
  const b = await activeIpBan(ipHash);
  return b ? NextResponse.json({ error: `이용 정지 · ${banUntilLabel(b.until)}` }, { status: 403 }) : null;
}

/** 손님 정지: 댓글 번호로 그 댓글의 IP 해시를 찾아 정지 (IP 해시는 화면·브라우저로 안 나감). 회원 댓글이면 false. */
export async function banGuestByComment(commentId: number, period: BanPeriod, reason: BanReason, by: string): Promise<boolean> {
  if (!URL_ || !SECRET || !Number.isSafeInteger(commentId)) return false;
  const r = await fetch(`${URL_}/rest/v1/comments?select=author_id,ip_hash,anon_nick&id=eq.${commentId}`, { headers: auth(), cache: "no-store" }).catch(() => null);
  const c = r?.ok ? ((await r.json()) as { author_id: string | null; ip_hash: string | null; anon_nick: string | null }[])[0] : undefined;
  if (!c || c.author_id || !c.ip_hash) return false;
  const res = await fetch(`${URL_}/rest/v1/bans`, {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ ip_hash: c.ip_hash, label: (c.anon_nick || "손님").slice(0, 20), until: banUntil(period), reason, created_by: by.slice(0, 40) }), cache: "no-store",
  }).catch(() => null);
  return !!res?.ok;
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

export type ActiveBanRow = Ban & { user_id: string | null; label: string | null; created_at: string; created_by: string | null; user: { nickname: string } | null; email?: string | null };

/** 운영 화면: 정지 중인 회원 (최근 정지 순). 영구 정지는 알림 메일을 보낼 이메일도 같이(운영자만 봄, 약관 제6조). */
export async function listActiveBans(): Promise<ActiveBanRow[]> {
  if (!URL_ || !SECRET) throw new Error("서버 설정 없음");
  const now = encodeURIComponent(new Date().toISOString());
  const res = await fetch(`${URL_}/rest/v1/bans?select=id,user_id,label,until,reason,created_at,created_by,user:profiles(nickname)&lifted_at=is.null&or=(until.is.null,until.gt.${now})&order=created_at.desc&limit=200`,
    { headers: auth(), cache: "no-store" });
  if (!res.ok) throw new Error(`읽기 실패 ${res.status}`);
  const rows = (await res.json()) as ActiveBanRow[];
  await Promise.all(rows.filter((r) => !r.until && r.user_id).map(async (r) => { r.email = await userEmail(r.user_id!); }));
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

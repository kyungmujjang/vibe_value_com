// 로그인 (Supabase Auth REST 직접 호출) — 서버 전용.
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { COOKIE, NICK_CHANGE_DAYS, loginEnabled } from "./session";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";

export type Tokens = { access_token: string; refresh_token: string; expires_in: number };
export type Me = { id: string; nickname: string | null };

export function cookieOpts(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}
export const REFRESH_MAX_AGE = 30 * 24 * 3600;

export function authorizeUrl(provider: string, redirectTo: string, challenge: string, scopes: string): string {
  const q = new URLSearchParams({ provider, redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: "s256" });
  if (scopes) q.set("scopes", scopes);
  return `${URL_}/auth/v1/authorize?${q}`;
}

async function token(grant: "pkce" | "refresh_token", body: object): Promise<Tokens | null> {
  try {
    const res = await fetch(`${URL_}/auth/v1/token?grant_type=${grant}`, {
      method: "POST", headers: { apikey: PUB, "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
    });
    if (!res.ok) return null;
    const t = (await res.json()) as Tokens;
    return t.access_token && t.refresh_token ? t : null;
  } catch {
    return null;
  }
}

export const exchangeCode = (code: string, verifier: string) => token("pkce", { auth_code: code, code_verifier: verifier });
export const refreshTokens = (refresh: string) => token("refresh_token", { refresh_token: refresh });

export async function signOut(access: string): Promise<void> {
  try {
    await fetch(`${URL_}/auth/v1/logout`, { method: "POST", headers: { apikey: PUB, Authorization: `Bearer ${access}` }, cache: "no-store" });
  } catch {}
}

/** 토큰 주인의 id (없거나 틀린 토큰이면 null). */
export async function userIdOf(access: string): Promise<string | null> {
  try {
    const res = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: PUB, Authorization: `Bearer ${access}` }, cache: "no-store" });
    if (!res.ok) return null;
    const id = ((await res.json()) as { id?: string }).id;
    return id && /^[0-9a-f-]{36}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** VIBEL 가입(닉네임·동의)을 마쳤는지. 확인 못 하면 null. */
export async function hasProfile(id: string): Promise<boolean | null> {
  try {
    const res = await fetch(`${URL_}/rest/v1/profiles?select=id&id=eq.${id}`, { headers: { apikey: PUB }, cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as unknown[]).length > 0;
  } catch {
    return null;
  }
}

/** 지금 로그인한 사람 (요청마다 한 번만 확인). 토큰 서명·만료 확인은 Supabase가 한다. */
export const currentUser = cache(async (): Promise<Me | null> => {
  if (!loginEnabled()) return null;
  const access = (await cookies()).get(COOKIE.access)?.value;
  if (!access || !URL_) return null;
  try {
    const res = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: PUB, Authorization: `Bearer ${access}` }, cache: "no-store" });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string };
    if (!user.id || !/^[0-9a-f-]{36}$/.test(user.id)) return null;
    const rows = await fetch(`${URL_}/rest/v1/profiles?select=nickname&id=eq.${user.id}`, { headers: { apikey: PUB }, cache: "no-store" });
    const prof = rows.ok ? ((await rows.json()) as { nickname: string }[]) : [];
    return { id: user.id, nickname: prof[0]?.nickname ?? null };
  } catch {
    return null;
  }
});

async function adminWrite(method: "POST" | "PATCH", path: string, body: unknown, prefer = "return=minimal"): Promise<Response> {
  if (!URL_ || !SECRET) throw new Error("서버 쓰기 설정 없음");
  return fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json", Prefer: prefer },
    body: JSON.stringify(body),
    cache: "no-store",
  });
}

/** 첫 로그인 닉네임. 이미 있으면 실패, 같은 닉네임이 있으면 "taken". */
// 가입 = 닉네임 + 필수 동의 (동의 시각·약관 판을 함께 저장, 2026-11-29)
export async function createProfile(id: string, nickname: string, termsVersion: string): Promise<"ok" | "taken" | "error"> {
  const res = await adminWrite("POST", "profiles", { id, nickname, agreed_at: new Date().toISOString(), terms_version: termsVersion });
  if (res.ok) return "ok";
  return res.status === 409 ? "taken" : "error";
}

export async function insertPost(p: { authorId: string; head: string; title: string; body: string }): Promise<number | null> {
  const res = await adminWrite("POST", "posts", { author_id: p.authorId, head: p.head, title: p.title, body: p.body }, "return=representation");
  if (!res.ok) return null;
  const rows = (await res.json()) as { id: number }[];
  return rows[0]?.id ?? null;
}

/** 글 수정 (글쓴이 확인은 부르는 쪽에서). 앱 글은 여기서 고치지 않음. */
export async function updatePost(id: number, authorId: string, p: { head: string; title: string; body: string }): Promise<boolean> {
  const since = new Date(Date.now() - 30 * 60_000).toISOString(); // lib/post.ts EDIT_SAVE_MS
  const res = await adminWrite("PATCH", `posts?id=eq.${id}&author_id=eq.${authorId}&head=neq.${encodeURIComponent("앱")}&deleted_at=is.null&created_at=gte.${encodeURIComponent(since)}`,
    { head: p.head, title: p.title, body: p.body, edited_at: new Date().toISOString() }, "return=representation");
  if (!res.ok) return false;
  return ((await res.json()) as unknown[]).length === 1;
}

export async function recentPostCount(authorId: string, sinceIso: string): Promise<number> {
  if (!URL_ || !SECRET) throw new Error("서버 쓰기 설정 없음");
  const res = await fetch(`${URL_}/rest/v1/posts?select=id&author_id=eq.${authorId}&created_at=gte.${encodeURIComponent(sinceIso)}`, {
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, Prefer: "count=exact", Range: "0-0" }, cache: "no-store",
  });
  return Number((res.headers.get("content-range") || "").split("/")[1] || 0);
}

/** 닉네임 바꾸기 (2026-12-01): 30일에 한 번. 조건(지난번 바꾼 지 30일)을 DB 조건에 같이 넣음.
 *  글·댓글은 profiles를 이어 읽으므로 옛 글 작성자 이름도 같이 바뀜. */
export async function changeNickname(id: string, nickname: string): Promise<"ok" | "taken" | "wait" | "error"> {
  const since = new Date(Date.now() - NICK_CHANGE_DAYS * 86_400_000).toISOString();
  const cond = encodeURIComponent(`(nickname_changed_at.is.null,nickname_changed_at.lt.${since})`);
  const res = await adminWrite("PATCH", `profiles?id=eq.${id}&or=${cond}`, { nickname, nickname_changed_at: new Date().toISOString() }, "return=representation");
  if (res.status === 409) return "taken";
  if (!res.ok) return "error";
  return ((await res.json()) as unknown[]).length === 1 ? "ok" : "wait";
}

/** 내 정보 화면용: 지난번 닉네임 바꾼 시각 (없으면 null). */
export async function nicknameChangedAt(id: string): Promise<string | null> {
  if (!URL_ || !SECRET) return null;
  try {
    const res = await fetch(`${URL_}/rest/v1/profiles?select=nickname_changed_at&id=eq.${id}`, {
      headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` }, cache: "no-store",
    });
    if (!res.ok) return null;
    return ((await res.json()) as { nickname_changed_at: string | null }[])[0]?.nickname_changed_at ?? null;
  } catch {
    return null;
  }
}

/** 회원 탈퇴 (2026-12-01): Supabase 로그인 계정을 지움 → profiles가 따라 지워지고,
 *  글·댓글은 작성자만 비워 남김(DB on delete set null, 화면 "탈퇴"). 주인 인증 기록은 함께 지워짐. */
export async function deleteAccount(id: string): Promise<boolean> {
  if (!URL_ || !SECRET || !/^[0-9a-f-]{36}$/.test(id)) return false;
  try {
    const res = await fetch(`${URL_}/auth/v1/admin/users/${id}`, {
      method: "DELETE", headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` }, cache: "no-store",
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

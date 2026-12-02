// 로그인 (Supabase Auth REST 직접 호출) — 서버 전용.
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { COOKIE, NICK_CHANGE_DAYS, loginEnabled } from "./session";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";

export type Tokens = { access_token: string; refresh_token: string; expires_in: number };
export type Me = { id: string; nickname: string | null; hasEmail: boolean; email: string | null }; // email: 서버에서만 씀(운영자 확인), 화면에 안 냄 // hasEmail: 가입에 이메일 필수 (2026-12-02 사용자)

export function cookieOpts(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}
export const REFRESH_MAX_AGE = 30 * 24 * 3600;

export function authorizeUrl(provider: string, redirectTo: string, challenge: string, scopes: string): string {
  const q = new URLSearchParams({ provider, redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: "s256" });
  if (scopes) q.set("scopes", scopes);
  return `${URL_}/auth/v1/authorize?${q}`;
}

async function token(grant: "pkce" | "refresh_token" | "id_token", body: object): Promise<Tokens | null> {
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

/** 구글 직접 받기 (lib/googleOauth.ts): 코드 → 구글 신원 토큰. 구글 비밀 키는 이 서버 요청에만. */
export async function googleIdToken(code: string, redirectUri: string): Promise<string | null> {
  const id = process.env.GOOGLE_CLIENT_ID, secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) return null;
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
      cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { id_token?: unknown };
    return typeof j.id_token === "string" ? j.id_token : null;
  } catch {
    return null;
  }
}
/** 구글 신원 토큰 → Supabase 세션 (Supabase가 서명·대상(클라이언트 ID)·nonce를 확인). */
export const idTokenLogin = (idToken: string, nonce: string) => token("id_token", { provider: "google", id_token: idToken, nonce });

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
    const user = (await res.json()) as { id?: string; email?: string | null };
    if (!user.id || !/^[0-9a-f-]{36}$/.test(user.id)) return null;
    const rows = await fetch(`${URL_}/rest/v1/profiles?select=nickname&id=eq.${user.id}`, { headers: { apikey: PUB }, cache: "no-store" });
    const prof = rows.ok ? ((await rows.json()) as { nickname: string }[]) : [];
    const email = typeof user.email === "string" && user.email.includes("@") ? user.email : null;
    return { id: user.id, nickname: prof[0]?.nickname ?? null, hasEmail: !!email, email };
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
  if (await nickHeld(nickname)) return "taken";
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
export async function updatePost(id: number, authorId: string, p: { head: string; title: string; body: string; noticeBoard?: string | null }): Promise<boolean> {
  const res = await adminWrite("PATCH", `posts?id=eq.${id}&author_id=eq.${authorId}&head=neq.${encodeURIComponent("앱")}&deleted_at=is.null`,
    { head: p.head, title: p.title, body: p.body, edited_at: new Date().toISOString(), ...(p.head === "공지" ? { notice_board: p.noticeBoard ?? null } : {}) }, "return=representation");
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
  if (await nickHeld(nickname)) return "taken";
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

/** 탈퇴한 닉네임 30일 묶음 (2026-12-02 사용자: 탈퇴해도 글·댓글에 닉네임이 남으므로, 바로 남이 가져가 그 사람인 척하지 않게).
 *  표가 아직 없거나 못 읽으면 묶지 않음(가입을 막지 않게). */
export async function nickHeld(nickname: string): Promise<boolean> {
  if (!URL_ || !SECRET) return false;
  try {
    const res = await fetch(`${URL_}/rest/v1/nickname_holds?select=nickname&nickname=eq.${encodeURIComponent(nickname)}&until=gt.${encodeURIComponent(new Date().toISOString())}&limit=1`, {
      headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` }, cache: "no-store",
    });
    return res.ok && ((await res.json()) as unknown[]).length > 0;
  } catch {
    return false;
  }
}

/** 탈퇴 전 (2026-12-02 사용자): 남는 글·댓글에 지금 닉네임을 적어 두고(author_nick), 그 닉네임을 30일 묶음. 하나라도 실패하면 false → 탈퇴 안 함. */
export async function keepNicknameOnLeave(id: string, nickname: string): Promise<boolean> {
  if (!URL_ || !SECRET || !/^[0-9a-f-]{36}$/.test(id)) return false;
  const until = new Date(Date.now() + NICK_HOLD_DAYS * 86_400_000).toISOString();
  const rs = await Promise.all([
    adminWrite("PATCH", `posts?author_id=eq.${id}`, { author_nick: nickname }),
    adminWrite("PATCH", `comments?author_id=eq.${id}`, { author_nick: nickname }),
    fetch(`${URL_}/rest/v1/nickname_holds?on_conflict=nickname`, {
      method: "POST", headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ nickname, until }), cache: "no-store",
    }),
  ].map((p) => p.catch(() => null)));
  return rs.every((r) => r?.ok);
}
const NICK_HOLD_DAYS = 30;

/** 회원 탈퇴 (2026-12-01): Supabase 로그인 계정을 지움 → profiles가 따라 지워지고,
 *  글·댓글은 남음(DB on delete set null). 화면 작성자 = 탈퇴 전에 적어 둔 닉네임(author_nick) 그대로 (2026-12-02). 주인 인증 기록은 함께 지워짐. */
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

// ── 이메일·비밀번호 (2026-12-01, A안: 이메일 인증 필수) ──
// 사람 확인 토큰(Turnstile)은 Supabase로 그대로 넘김: Supabase 인증 설정의 캡차를 켜 두면 공개 키로 Supabase를 직접 불러도 막힘.
// Supabase 오류 본문은 화면·로그에 내보내지 않고 error_code만 봄.
type AuthErr = { error_code?: string; code?: string | number };
async function authCall(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; data: unknown }> {
  if (!URL_) return { status: 503, data: null };
  try {
    const res = await fetch(`${URL_}/auth/v1/${path}`, {
      method, cache: "no-store",
      headers: { apikey: PUB, "Content-Type": "application/json", ...(access ? { Authorization: `Bearer ${access}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  } catch {
    return { status: 503, data: null };
  }
}
const errCode = (d: unknown) => String((d as AuthErr | null)?.error_code ?? "");
const captcha = (t: string) => ({ gotrue_meta_security: { captcha_token: t } });

export type EmailResult = "ok" | "captcha" | "weak" | "limit" | "error";
const common = (status: number, d: unknown): EmailResult =>
  status < 300 ? "ok" : errCode(d).startsWith("captcha") ? "captcha" : errCode(d) === "weak_password" ? "weak"
    : status === 429 || errCode(d).includes("rate_limit") ? "limit" : "error";

/** 가입: 인증 메일이 감. 이미 있는 이메일도 Supabase가 똑같이 "ok"를 돌려줌(가입 여부를 알려 주지 않음).
 *  인증 링크는 PKCE 꼴(?code=)로 /login?verified=1 로 돌아옴 — 코드는 쓰지 않고 이메일·비밀번호로 다시 로그인. */
export async function emailSignup(email: string, password: string, captchaToken: string, origin: string, challenge: string): Promise<EmailResult> {
  const r = await authCall("POST", `signup?redirect_to=${encodeURIComponent(`${origin}/login?verified=1`)}`,
    { email, password, code_challenge: challenge, code_challenge_method: "s256", ...captcha(captchaToken) });
  return common(r.status, r.data);
}

export async function resendSignup(email: string, captchaToken: string, origin: string): Promise<EmailResult> {
  const r = await authCall("POST", `resend?redirect_to=${encodeURIComponent(`${origin}/login?verified=1`)}`, { type: "signup", email, ...captcha(captchaToken) });
  return common(r.status, r.data);
}

export type LoginResult = Tokens | "wrong" | "unconfirmed" | "captcha" | "limit" | "error";
export async function passwordLogin(email: string, password: string, captchaToken: string): Promise<LoginResult> {
  const r = await authCall("POST", "token?grant_type=password", { email, password, ...captcha(captchaToken) });
  const t = r.data as Tokens | null;
  if (r.status < 300 && t?.access_token && t.refresh_token) return t;
  const c = errCode(r.data);
  if (c === "email_not_confirmed") return "unconfirmed";
  if (c === "invalid_credentials" || (r.status === 400 && !c)) return "wrong";
  const k = common(r.status, r.data);
  return k === "captcha" || k === "limit" ? k : "error";
}

/** 비밀번호 재설정 메일 (PKCE: 같은 브라우저에서 열어야 함). 있는 이메일인지 알려 주지 않음. */
export async function recoverPassword(email: string, captchaToken: string, origin: string, challenge: string): Promise<EmailResult> {
  const r = await authCall("POST", `recover?redirect_to=${encodeURIComponent(`${origin}/auth/callback`)}`,
    { email, code_challenge: challenge, code_challenge_method: "s256", ...captcha(captchaToken) });
  return common(r.status, r.data);
}

export async function updatePassword(access: string, password: string): Promise<"ok" | "same" | "weak" | "error"> {
  const r = await authCall("PUT", "user", { password }, access);
  if (r.status < 300) return "ok";
  const c = errCode(r.data);
  return c === "same_password" ? "same" : c === "weak_password" ? "weak" : "error";
}

// ── 로그인 수단 연결 (Supabase "Manual linking"을 켜야 함) ──
export type Identity = { identity_id: string; provider: string };
export async function listIdentities(access: string): Promise<Identity[] | null> {
  const r = await authCall("GET", "user", undefined, access);
  if (r.status >= 300) return null;
  const ids = (r.data as { identities?: { identity_id?: string; provider?: string }[] } | null)?.identities ?? [];
  return ids.filter((i) => i.identity_id && i.provider).map((i) => ({ identity_id: String(i.identity_id), provider: String(i.provider) }));
}

/** 연결 시작 주소 (공급자 로그인 화면). 실패하면 null. */
export async function linkUrl(access: string, provider: string, redirectTo: string, challenge: string, scopes: string): Promise<string | null> {
  const q = new URLSearchParams({ provider, redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: "s256", skip_http_redirect: "true" });
  if (scopes) q.set("scopes", scopes);
  const r = await authCall("GET", `user/identities/authorize?${q}`, undefined, access);
  const url = (r.data as { url?: string } | null)?.url;
  return r.status < 300 && typeof url === "string" && url.startsWith("https://") ? url : null;
}

export async function unlinkIdentity(access: string, identityId: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(identityId)) return false;
  const r = await authCall("DELETE", `user/identities/${identityId}`, undefined, access);
  return r.status < 300;
}

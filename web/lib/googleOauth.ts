// 구글 로그인을 우리 주소로 받기 (2026-12-02 사용자: 구글 동의 화면에 supabase.co 대신 vibellonia.com이 보이게). 순수 함수 — 서버 호출은 lib/auth.ts.
// 흐름: /auth/login?provider=google → 구글(돌아올 곳 = 우리 /auth/google/callback, state·nonce) → 코드를 구글 비밀 키로 신원 토큰(id_token)과 바꿈
//       → Supabase에 그 토큰으로 로그인(grant_type=id_token) → 지금과 같은 세션. 구글 사용자 번호가 같아 기존 회원은 같은 계정.
// GOOGLE_CLIENT_ID·GOOGLE_CLIENT_SECRET이 없거나 대표 주소(www.vibellonia.com)가 아니면 예전처럼 Supabase를 거침 (구글에 등록한 돌아올 곳이 이 주소 하나라서).
import { createHash, randomBytes } from "node:crypto";

export const GOOGLE_HOST = "www.vibellonia.com";
export const GOOGLE_CALLBACK = `https://${GOOGLE_HOST}/auth/google/callback`;
export const GOOGLE_SCOPES = "openid email";

/** 직접 받기를 쓸지: 키가 다 있고, 지금 요청이 대표 주소일 때만. */
export function googleDirect(host: string | null, env: { id?: string; secret?: string }): boolean {
  return Boolean(env.id && env.secret && host?.toLowerCase() === GOOGLE_HOST);
}

/** 위조 방지 state + 재사용 방지 nonce (구글엔 sha256 hex, Supabase엔 원래 값). */
export function makeGoogleState(): { state: string; nonce: string; nonceHash: string } {
  const state = randomBytes(24).toString("base64url");
  const nonce = randomBytes(24).toString("base64url");
  return { state, nonce, nonceHash: createHash("sha256").update(nonce).digest("hex") };
}

export function googleAuthorizeUrl(clientId: string, state: string, nonceHash: string): string {
  const q = new URLSearchParams({
    client_id: clientId, redirect_uri: GOOGLE_CALLBACK, response_type: "code", scope: GOOGLE_SCOPES,
    state, nonce: nonceHash, prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** 돌아온 state가 쿠키의 것과 같은지 (길이가 같을 때만 비교). */
export function stateMatches(got: string | null, saved: unknown): boolean {
  return typeof saved === "string" && saved.length >= 20 && typeof got === "string" && got === saved;
}

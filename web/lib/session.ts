// 로그인 보조 (순수 함수 — 테스트 가능). 토큰 값은 로그·화면에 내보내지 않는다.
import { createHash, randomBytes } from "node:crypto";

export const PROVIDERS = { github: "GitHub", kakao: "카카오", google: "구글" } as const;
export type Provider = keyof typeof PROVIDERS;

// 범위: Supabase 로그인은 GitHub·구글에서 이메일을 못 받으면 로그인 자체가 실패함 → 이메일 범위는 요청한다.
// 이메일은 Supabase 로그인 기록(auth.users)에만 남고 VIBEL 표(profiles 등)·화면에는 안 씀. 처리방침에 고지.
// 카카오는 이메일 받으려면 비즈 앱 심사 → 닉네임 범위만 + Supabase "이메일 없는 사용자 허용" 켜기.
export const SCOPES: Record<Provider, string> = {
  github: "read:user user:email",
  kakao: "profile_nickname",
  google: "openid email",
};

/** 로그인 켜기 스위치 (서버 환경 변수 LOGIN_ENABLED=1). 꺼져 있으면 로그인·글쓰기 화면과 주소가 모두 닫힘.
 *  2026-11-28 사용자 결정: 처리방침 연락처 등 준비 전까지 로그인 숨김. */
export const loginEnabled = () => process.env.LOGIN_ENABLED === "1";

/** 로그인이 꺼져 있을 때 닫는 주소. */
export function isLoginPath(path: string): boolean {
  return /^\/(login|write|onboarding|auth)(\/|$)/.test(path) || /^\/api\/(posts|profile)(\/|$)/.test(path);
}

export const COOKIE = { access: "vb_at", refresh: "vb_rt", pkce: "vb_pkce" } as const;

export function isProvider(p: unknown): p is Provider {
  return typeof p === "string" && Object.prototype.hasOwnProperty.call(PROVIDERS, p);
}

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function makePkce(): { verifier: string; challenge: string } {
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

/** 로그인 뒤 돌아갈 곳: 우리 사이트 안 경로만 (열린 리다이렉트 막기). */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.length > 200) return "/";
  if (/[\r\n]/.test(next) || next.startsWith("/auth/")) return "/";
  return next;
}

/** JWT 만료 시각(초). 서명은 여기서 안 봄 — 진짜 확인은 Supabase /auth/v1/user 가 한다. */
export function jwtExp(token: string): number {
  try {
    const part = token.split(".")[1];
    const json = JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return typeof json.exp === "number" ? json.exp : 0;
  } catch {
    return 0;
  }
}

export function needsRefresh(access: string | undefined, nowSec = Math.floor(Date.now() / 1000)): boolean {
  return !access || jwtExp(access) - 60 < nowSec;
}

export const NICK = /^[가-힣a-zA-Z0-9_]{2,12}$/;
const RESERVED = /운영자|관리자|admin|vibel|ㅇㅇ/i;

export function checkNickname(n: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const v = typeof n === "string" ? n.trim() : "";
  if (!NICK.test(v)) return { ok: false, error: "닉네임은 한글·영문·숫자·_ 2~12자" };
  if (RESERVED.test(v)) return { ok: false, error: "쓸 수 없는 닉네임" };
  return { ok: true, value: v };
}

/** 쿠키를 쓰는 POST는 우리 사이트에서 온 요청만 (다른 사이트가 몰래 보내는 요청 막기). */
export function sameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

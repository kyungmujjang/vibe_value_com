// 로그인 보조 (순수 함수 — 테스트 가능). 토큰 값은 로그·화면에 내보내지 않는다.
import { createHash, randomBytes } from "node:crypto";

export const PROVIDERS = { github: "GitHub", kakao: "Kakao", google: "Google" } as const; // 화면 이름은 영어 (2026-12-01 사용자)
export type Provider = keyof typeof PROVIDERS;

// 범위: Supabase 로그인은 GitHub·구글에서 이메일을 못 받으면 로그인 자체가 실패함 → 이메일 범위는 요청한다.
// 이메일은 Supabase 로그인 기록(auth.users)에만 남고 VIBEL 표(profiles 등)·화면에는 안 씀. 처리방침에 고지.
// 카카오: Supabase 로그인 서버가 account_email·profile_image·profile_nickname을 항상 요청함(바꿀 수 없음, supabase/auth kakao.go 확인)
//   → 카카오 앱에 세 동의 항목을 다 설정해야 KOE205 오류가 안 남. 이메일은 "선택 동의" + Supabase "이메일 없는 사용자 허용".
//   여기서 더 붙일 범위는 없음(빈 값이면 scopes를 안 보냄).
export const SCOPES: Record<Provider, string> = {
  github: "read:user user:email",
  kakao: "",
  google: "openid email",
};

/** 화면에 보일 공급자 (서버 환경 변수 LOGIN_PROVIDERS="github,kakao,google"). 기본 GitHub만 —
 *  Supabase에 설정 안 한 공급자 버튼을 누르면 오류 화면이 나오므로, 설정을 마친 것만 켠다. */
export function enabledProviders(raw: string | undefined = process.env.LOGIN_PROVIDERS): Provider[] {
  const list = (raw ?? "github").split(",").map((x) => x.trim().toLowerCase()).filter(isProvider);
  return [...new Set(list)];
}

/** 로그인 켜기 스위치 (서버 환경 변수 LOGIN_ENABLED=1). 꺼져 있으면 로그인·글쓰기 화면과 주소가 모두 닫힘.
 *  2026-11-28 사용자 결정: 처리방침 연락처 등 준비 전까지 로그인 숨김. */
export const loginEnabled = () => process.env.LOGIN_ENABLED === "1";

/** 로그인이 꺼져 있을 때 닫는 주소. */
export function isLoginPath(path: string): boolean {
  return /^\/(login|signup|write|onboarding|auth|me|forgot|reset)(\/|$)/.test(path) || /^\/api\/(posts|profile|auth)(\/|$)/.test(path);
}

/** 이메일·비밀번호 가입·로그인 스위치 (PASSWORD_LOGIN=1, 로그인도 켜져 있어야). 2026-12-01 사용자 결정(A안: 이메일 인증).
 *  처리방침 새 항목(이메일·비밀번호·메일 발송 업체)을 7일 전에 알린 뒤 켬. */
export const passwordLoginEnabled = () => loginEnabled() && process.env.PASSWORD_LOGIN === "1";

/** 비밀번호 로그인이 꺼져 있을 때 닫는 주소. */
export function isPasswordPath(path: string): boolean {
  return /^\/(forgot|reset)(\/|$)/.test(path) || /^\/api\/auth\/(email|password)(\/|$)/.test(path);
}

/** 이메일: 흔한 꼴만 (진짜 확인은 인증 메일). 소문자로. */
export function checkEmail(e: unknown): string | null {
  const v = typeof e === "string" ? e.trim().toLowerCase() : "";
  return v.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(v) ? v : null;
}

/** 비밀번호: 8~72자(bcrypt 한계), 영문과 숫자 둘 다. 고쳐야 할 이유를 돌려줌, 괜찮으면 null. */
export const PW_MIN = 8;
export function passwordProblem(pw: unknown, email = ""): string | null {
  if (typeof pw !== "string" || pw.length < PW_MIN) return `비밀번호 ${PW_MIN}자 이상`;
  if (Buffer.byteLength(pw, "utf8") > 72) return "비밀번호가 너무 김";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "영문과 숫자를 섞어야 함";
  if (email && pw.toLowerCase().includes(email.split("@")[0].toLowerCase()) && email.split("@")[0].length >= 4) return "이메일 앞부분이 든 비밀번호는 못 씀";
  return null;
}

/** 글쓰기 스위치 (WRITE_ENABLED=1, 로그인도 켜져 있어야). 2026-11-28 사용자 결정: 글쓰기는 런칭 직전에 엶 → 로그인만 먼저 열 수 있게 따로 둠. */
export const writeEnabled = () => loginEnabled() && process.env.WRITE_ENABLED === "1";

/** 글쓰기 주소 (글쓰기가 꺼져 있으면 닫음). */
export function isWritePath(path: string): boolean {
  return /^\/write(\/|$)/.test(path) || /^\/api\/(posts|apps)(\/|$)/.test(path) || /^\/apps\/new(\/|$)/.test(path)
    || /^\/p\/\d+\/edit(\/|$)/.test(path);
}

/** 운영자 = 서버 환경 변수 ADMIN_NICKNAMES(쉼표)에 있는 닉네임 (닉네임은 한 번 정하면 못 바꾸고 겹치지 않음). 공지를 쓸 수 있음. */
export function isAdmin(nickname: string | null | undefined): boolean {
  if (!nickname) return false;
  return (process.env.ADMIN_NICKNAMES || "").split(",").map((s) => s.trim()).filter(Boolean).includes(nickname);
}

/** 운영자 이메일 (서버 환경 변수 ADMIN_EMAILS, 쉼표). 2026-12-02 사용자: "운영자"처럼 막힌 닉네임을 운영자가 쓰려면.
 *  운영 권한은 닉네임(ADMIN_NICKNAMES)으로 판단하므로, 운영자 닉네임은 이 이메일로 로그인한 계정만 가입 때 가질 수 있음
 *  (아니면 아무나 먼저 "운영자"로 가입해 권한을 가져감). 같은 닉네임은 DB에서 하나뿐이라 한 번 가지면 남이 못 씀. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  return (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).includes(e);
}
/** 이 닉네임으로 이 이메일 계정이 가입해도 되나: 운영자 닉네임이면 운영자 이메일만, 아니면 누구나. */
export function adminSignupAllowed(nickname: string, email: string | null | undefined): boolean {
  return !isAdmin(nickname) || isAdminEmail(email);
}

/** 가입 동의: 약관·개인정보 수집·이용·만 14세 이상 셋 다 필수. 바뀌면 TERMS_VERSION을 올림. */
export const TERMS_VERSION = "2026-12-02";
export function checkAgree(a: unknown): boolean {
  const o = (a ?? {}) as Record<string, unknown>;
  return o.terms === true && o.privacy === true && o.age === true;
}

export const COOKIE = { access: "vb_at", refresh: "vb_rt", pkce: "vb_pkce", google: "vb_g" } as const;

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
const RESERVED = /운영자|관리자|admin|vibel|손님|탈퇴/i; // 탈퇴 = 탈퇴한 작성자 표시 (2026-12-01)

/** allowReserved: 운영자 닉네임을 운영자 이메일 계정이 가입할 때만 true (2026-12-02, adminSignupAllowed). */
export function checkNickname(n: unknown, allowReserved = false): { ok: true; value: string } | { ok: false; error: string } {
  const v = typeof n === "string" ? n.trim() : "";
  if (!NICK.test(v)) return { ok: false, error: "닉네임은 한글·영문·숫자·_ 2~12자" };
  if (RESERVED.test(v) && !allowReserved) return { ok: false, error: "쓸 수 없는 닉네임" };
  return { ok: true, value: v };
}

/** 닉네임 바꾸기 간격 (2026-12-01): 30일에 한 번. 바꾼 시각 = profiles.nickname_changed_at */
export const NICK_CHANGE_DAYS = 30;
export function nextNickChange(changedAt: string | null | undefined, now = Date.now()): number | null {
  if (!changedAt) return null;
  const t = Date.parse(changedAt) + NICK_CHANGE_DAYS * 86_400_000;
  return Number.isFinite(t) && t > now ? t : null;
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

// 댓글 입력 검사·비밀번호 해시·IP 처리 (서버 전용). 화면 문구는 짧은 "~음/~됨" 꼴.
// 원본 IP는 저장하지 않는다: HMAC 해시(남용 막기·같은 사람 번호 잇기용)만. 화면엔 글 안 댓글 순서 번호(손님1).
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const MAX_BODY = 400;
export const MAX_NICK = 12;
export const MIN_PW = 4;
export const MAX_PW = 64;
export const DEFAULT_NICK = "손님";  // DC "ㅇㅇ"를 그대로 따라 하지 않음 (2026-11-29 사용자 결정)

// 비회원 링크 금지 (피싱·홍보 통로). 주소 모양이면 막는다.
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|kr|io|app|dev|ai|co|me|xyz|link|site|shop|ly|gg|to|vercel\.app)\b)/i;
const CONTROL = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g;
const RESERVED_NICK = /운영자|관리자|admin|vibel|^손님\d/i;  // 손님3처럼 번호 붙은 이름은 남의 번호 흉내

export type CommentInput = { nick?: unknown; password?: unknown; body?: unknown };
export type CleanComment = { nick: string; password: string; body: string };

export function validateAnonComment(input: CommentInput): { ok: true; value: CleanComment } | { ok: false; error: string } {
  const body = typeof input.body === "string" ? input.body.replace(CONTROL, "").trim() : "";
  const nickRaw = typeof input.nick === "string" ? input.nick.replace(CONTROL, "").trim() : "";
  const nick = nickRaw || DEFAULT_NICK;
  const password = typeof input.password === "string" ? input.password : "";
  if (!body) return { ok: false, error: "댓글 내용 없음" };
  if ([...body].length > MAX_BODY) return { ok: false, error: `댓글은 ${MAX_BODY}자까지` };
  if ([...nick].length > MAX_NICK) return { ok: false, error: `닉네임은 ${MAX_NICK}자까지` };
  if (RESERVED_NICK.test(nick)) return { ok: false, error: "쓸 수 없는 닉네임" };
  if (password.length < MIN_PW || password.length > MAX_PW) return { ok: false, error: `비밀번호 ${MIN_PW}자 이상 (수정·삭제용)` };
  if (LINK.test(body) || LINK.test(nick)) return { ok: false, error: "링크는 회원만" };
  return { ok: true, value: { nick, password, body } };
}

/** 회원 댓글 본문 (2026-11-30): 길이·제어 문자만. 링크는 회원이라 허용. */
export function validateMemberBody(body: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const v = typeof body === "string" ? body.replace(CONTROL, "").trim() : "";
  if (!v) return { ok: false, error: "댓글 내용 없음" };
  if ([...v].length > MAX_BODY) return { ok: false, error: `댓글은 ${MAX_BODY}자까지` };
  return { ok: true, value: v };
}

/** 댓글 수정·삭제 요청: 비밀번호 형식만 (맞는지는 DB 해시와 비교). */
export function checkPassword(pw: unknown): string | null {
  return typeof pw === "string" && pw.length >= MIN_PW && pw.length <= MAX_PW ? pw : null;
}

/** 수정한 본문: 새 댓글과 같은 규칙 (길이·링크 금지·제어 문자 제거). */
export function validateEditBody(body: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const v = typeof body === "string" ? body.replace(CONTROL, "").trim() : "";
  if (!v) return { ok: false, error: "댓글 내용 없음" };
  if ([...v].length > MAX_BODY) return { ok: false, error: `댓글은 ${MAX_BODY}자까지` };
  if (LINK.test(v)) return { ok: false, error: "링크는 회원만" };
  return { ok: true, value: v };
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 32);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [kind, saltB64, hashB64] = stored.split("$");
  if (kind !== "scrypt" || !saltB64 || !hashB64) return false;
  const want = Buffer.from(hashB64, "base64");
  const got = scryptSync(pw, Buffer.from(saltB64, "base64"), want.length);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** 요청 머리글에서 접속 IP. Vercel이 넣어 주는 값을 먼저 믿는다 (사용자가 꾸민 X-Forwarded-For 앞쪽 값은 덜 믿음). */
export function clientIp(get: (name: string) => string | null): string {
  const v = get("x-vercel-forwarded-for") || get("x-real-ip") || (get("x-forwarded-for") || "").split(",")[0];
  return (v || "").trim().toLowerCase();
}


/** 남용 막기용 IP 해시 (salt는 서버 환경 변수, 저장소에 두지 않음). */
export function hashIp(ip: string, salt: string): string {
  return createHmac("sha256", salt).update(ip).digest("hex");
}

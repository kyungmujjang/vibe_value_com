// 비회원 요청 공통: 같은 사이트 확인 + IP 해시(원본 IP는 안 씀). 서버 전용.
import "server-only";
import type { NextRequest } from "next/server";
import { clientIp, hashIp } from "./comment";
import { sameOrigin } from "./session";

const SALT = process.env.IP_HASH_SALT || "";
const PROD = process.env.NODE_ENV === "production";

/** 문제가 있으면 [상태, 문구], 없으면 IP 해시. */
export function visitor(req: NextRequest): { ipHash: string } | { status: number; error: string } {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return { status: 403, error: "잘못된 요청" };
  if (!SALT && PROD) return { status: 503, error: "서버 설정 없음" };
  return { ipHash: hashIp(clientIp((n) => req.headers.get(n)) || "unknown", SALT || "dev-salt") };
}

export async function readJson(req: NextRequest, max = 2_000): Promise<Record<string, unknown> | null> {
  const raw = await req.text();
  if (raw.length > max) return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** 서버 화면에서 지금 방문자의 투표 열쇠 ('ip:' + IP 해시). 소금 값이 없으면 null. */
/** 추천 열쇠 (2026-12-02): 회원은 회원 번호, 손님은 IP 해시. */
export function voterKeyFor(userId: string | null | undefined, get: (name: string) => string | null): string | null {
  return userId ? `u:${userId}` : voterKeyFromHeaders(get);
}

export function voterKeyFromHeaders(get: (name: string) => string | null): string | null {
  if (!SALT && PROD) return null;
  return `ip:${hashIp(clientIp(get) || "unknown", SALT || "dev-salt")}`;
}

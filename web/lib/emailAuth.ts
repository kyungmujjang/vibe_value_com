// 이메일·비밀번호 API 공통 (2026-12-01): 같은 사이트·스위치·IP 해시 하루 횟수·입력 읽기. 서버 전용.
import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { bumpLimit } from "./limit";
import { passwordLoginEnabled } from "./session";
import { readJson, visitor } from "./visitor";

export const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** 하루 횟수 (IP 해시당). 가입·메일은 메일 업체 한도·남의 메일함 폭탄을 막으려고 적게. */
export const DAILY = { signup: 5, resend: 5, recover: 5, login: 40 } as const;

/** 문제가 있으면 응답, 없으면 본문. */
export async function begin(req: NextRequest, kind: keyof typeof DAILY): Promise<NextResponse | Record<string, unknown>> {
  if (!passwordLoginEnabled()) return fail(404, "없음");
  const v = visitor(req);
  if ("status" in v) return fail(v.status, v.error);
  const body = await readJson(req, 4_000); // Turnstile 토큰이 길 수 있음
  if (!body) return fail(400, "잘못된 요청");
  const ok = await bumpLimit(`${kind}:${v.ipHash}`, DAILY[kind]);
  if (ok === null) return fail(503, "실패");
  if (!ok) return fail(429, "오늘 횟수를 다 씀");
  return body;
}

export const captchaOf = (b: Record<string, unknown>) => (typeof b.captcha === "string" ? b.captcha.slice(0, 2048) : "");

/** 인증·재설정 메일을 요청했으면 하루 개수 +1 (운영 화면 "인증 메일", Resend 무료 한도 대비). 실패해도 응답엔 영향 없음. */
export async function countMail(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "", key = process.env.SUPABASE_SECRET_KEY || "";
  if (!url || !key) return;
  await fetch(`${url}/rest/v1/rpc/bump_mail`, {
    method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: "{}", cache: "no-store",
  }).catch(() => undefined);
}

/** Supabase 결과 → 응답 (입력을 고쳐야 하는 것만 문구, 나머지는 상태만). */
export function reply(r: "ok" | "captcha" | "weak" | "limit" | "error"): NextResponse {
  if (r === "ok") return NextResponse.json({ ok: true });
  if (r === "captcha") return fail(400, "사람 확인 다시");
  if (r === "weak") return fail(400, "더 어려운 비밀번호 필요");
  if (r === "limit") return fail(429, "잠시 뒤 다시");
  return fail(503, "실패");
}

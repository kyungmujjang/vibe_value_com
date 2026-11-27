// 무료 점수 내기: 점검 서버(FastAPI)의 /quick/url · /quick/code 로 넘김. 가입 없이 IP당 하루 3번.
// 붙여 넣은 코드에는 진짜 키가 있을 수 있음 → 저장·로그 안 함, 점검 서버 응답(가린 값)만 돌려줌.
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, hashIp } from "@/lib/comment";
import { allow } from "@/lib/guard";

const SCANNER = process.env.SCANNER_URL || "http://127.0.0.1:8000";
const SCANNER_TOKEN = process.env.SCANNER_TOKEN || ""; // 점검 서버 열쇠 (서버 전용, 점검 서버의 VIBE_SCANNER_TOKEN과 같은 값)
const SALT = process.env.IP_HASH_SALT || "dev-salt";
const MAX_REQUEST = 600_000; // 코드 붙여넣기 500KB + 여유
const DAILY = Number(process.env.FREE_DAILY_LIMIT || 3);

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_REQUEST) return fail(413, "코드가 너무 김 (500KB까지)");
  let data: { url?: unknown; code?: unknown; filename?: unknown };
  try {
    data = JSON.parse(raw);
  } catch {
    return fail(400, "잘못된 요청");
  }
  const ipHash = hashIp(clientIp((n) => req.headers.get(n)) || "unknown", SALT);
  if (!allow(`s:${ipHash}`, DAILY, 24 * 3600_000)) return fail(429, `오늘 무료 점검 ${DAILY}번 다 씀`);

  let path: string, payload: unknown;
  if (typeof data.url === "string" && data.url.trim()) {
    const url = data.url.trim();
    if (url.length > 2000) return fail(400, "주소가 너무 김");
    path = "/quick/url";
    payload = { url };
  } else if (typeof data.code === "string" && data.code.trim()) {
    const name = typeof data.filename === "string" && /^[\w.\-]{1,80}$/.test(data.filename) ? data.filename : "main.py";
    path = "/quick/code";
    payload = { files: [{ path: name, text: data.code }] };
  } else {
    return fail(400, "주소나 코드 없음");
  }

  try {
    const res = await fetch(`${SCANNER}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Scanner-Token": SCANNER_TOKEN },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const out = await res.json().catch(() => null);
    if (!res.ok || !out) {
      const detail = out && typeof out.detail === "string" ? out.detail.slice(0, 120) : "점검 실패";
      return fail(res.status === 400 ? 400 : 502, detail);
    }
    return NextResponse.json(out);
  } catch {
    return fail(504, "점검 서버 응답 없음");
  }
}

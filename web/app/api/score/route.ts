// 무료 점검 (배포 주소만): 점검 서버(FastAPI)의 /quick/url 로 넘김. 가입 없이 IP당 하루 3번.
// 붙여 넣은 코드는 서버로 받지 않음 (2026-11-29) — 브라우저 안에서 점검(lib/check/quick.ts). 코드가 오면 거절.
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, hashIp } from "@/lib/comment";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { sameOrigin } from "@/lib/session";

const SCANNER = process.env.SCANNER_URL || "http://127.0.0.1:8000";
const SCANNER_TOKEN = process.env.SCANNER_TOKEN || ""; // 점검 서버 열쇠 (서버 전용, 점검 서버의 VIBE_SCANNER_TOKEN과 같은 값)
const SALT = process.env.IP_HASH_SALT || "";
const PROD = process.env.NODE_ENV === "production";
const MAX_REQUEST = 4_000; // 주소만 받음
const DAILY = Number(process.env.FREE_DAILY_LIMIT || 3);
// 같은 주소 결과 10분 재사용 (2026-11-29): 링크가 퍼져 여러 사람이 같은 사이트를 점검할 때 남의 사이트·점검 서버 부하를 줄임.
// 서버 메모리에만(서버마다 따로), 결과는 등급·경보 이름뿐. 재사용하면 하루 횟수를 쓰지 않음.
const CACHE_MS = 10 * 60_000, CACHE_MAX = 300;
const cache = new Map<string, { at: number; out: unknown }>();
const cacheKey = (url: string) => { try { const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`); return `${u.protocol}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, "")}${u.search}`; } catch { return url; } };

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  // 우리 화면에서 온 요청만 (남이 스크립트로 우리 서버를 점검 통로로 쓰지 않게). 브라우저 POST는 Origin을 붙임.
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  if (!SALT && PROD) return fail(503, "서버 설정 없음");
  const raw = await req.text();
  if (raw.length > MAX_REQUEST) return fail(413, "주소가 너무 김");
  let data: { url?: unknown };
  try {
    data = JSON.parse(raw);
  } catch {
    return fail(400, "잘못된 요청");
  }
  const ipHash = hashIp(clientIp((n) => req.headers.get(n)) || "unknown", SALT || "dev-salt");
  if (!allow(`s:${ipHash}`, 2, 10_000)) return fail(429, "잠시 뒤 다시"); // 한 서버 안 빠른 연타

  let path: string, payload: unknown;
  if (typeof data.url === "string" && data.url.trim()) {
    const url = data.url.trim();
    if (url.length > 2000) return fail(400, "주소가 너무 김");
    path = "/quick/url";
    payload = { url };
    const hit = cache.get(cacheKey(url));
    if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json(hit.out);
  } else {
    return fail(400, "주소 없음");
  }
  // 하루 횟수는 DB에서 셈 (서버마다 따로 세지 않게). 입력이 맞는 요청만 셈
  const ok = await bumpLimit(`score:${ipHash}`, DAILY);
  if (ok === false) return fail(429, `오늘 무료 점검 ${DAILY}번 다 씀`);
  if (ok === null && PROD) return fail(503, "잠시 뒤 다시");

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
    if (path === "/quick/url" && !out.blocked) {
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
      cache.set(cacheKey((payload as { url: string }).url), { at: Date.now(), out });
    }
    return NextResponse.json(out);
  } catch {
    return fail(504, "점검 서버 응답 없음");
  }
}

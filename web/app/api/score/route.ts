// 무료 평가 (배포 주소만): 평가 서버(FastAPI)의 /quick/url 로 넘김. 가입 없이. 하루 횟수 제한은 없앰(2026-11-30 사용자) — 남의 사이트를 마구 긁는 통로가 되지 않게 IP당 하루 50번 안전 상한만.
// 붙여 넣은 코드는 서버로 받지 않음 (2026-11-29) — 브라우저 안에서 평가(lib/check/quick.ts). 코드가 오면 거절.
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, hashIp } from "@/lib/comment";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { sameOrigin } from "@/lib/session";
import { getCached, putCached } from "@/lib/scoreCache";
import { scanUrl } from "@/lib/scanner";

const SALT = process.env.IP_HASH_SALT || "";
const PROD = process.env.NODE_ENV === "production";
const MAX_REQUEST = 4_000; // 주소만 받음
const DAILY = Number(process.env.FREE_DAILY_LIMIT || 50);
// 같은 주소 결과 10분 재사용 (2026-11-29): DB(lib/scoreCache.ts, 서버가 여러 대여도 같이 씀). 재사용하면 하루 횟수를 쓰지 않음.

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  // 우리 화면에서 온 요청만 (남이 스크립트로 우리 서버를 평가 통로로 쓰지 않게). 브라우저 POST는 Origin을 붙임.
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

  let payload: { url: string };
  if (typeof data.url === "string" && data.url.trim()) {
    const url = data.url.trim();
    if (url.length > 2000) return fail(400, "주소가 너무 김");
    payload = { url };
    const hit = await getCached(url);
    if (hit) return NextResponse.json(hit);
  } else {
    return fail(400, "주소 없음");
  }
  // 하루 횟수는 DB에서 셈 (서버마다 따로 세지 않게). 입력이 맞는 요청만 셈
  const ok = await bumpLimit(`score:${ipHash}`, DAILY);
  if (ok === false) return fail(429, "오늘 너무 많음");
  if (ok === null && PROD) return fail(503, "잠시 뒤 다시");

  const r = await scanUrl(payload.url);
  if (!r.ok) return fail(r.status, r.error);
  if (!r.out.blocked) await putCached(payload.url, r.out);
  return NextResponse.json(r.out);
}

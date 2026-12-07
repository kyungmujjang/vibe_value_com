// 앱 등록 (회원만, 글쓰기가 열려 있을 때만 — proxy.ts). 같은 사이트 요청만, 1분 1개·하루 3개.
// 본문: multipart (name·tagline·category·url·body + icon 1장 + shots 최대 5장). 그림은 브라우저가 줄여서 보내고 서버가 다시 그려 저장.
import { NextResponse, type NextRequest } from "next/server";
import { banBlock } from "@/lib/ban";
import { APP_LIMITS, validateApp } from "@/lib/app";
import { appsToday, saveApp } from "@/lib/appStore";
import { currentUser } from "@/lib/auth";
import { checkLink } from "@/lib/linkCheck";
import { allow, refund } from "@/lib/guard";
import { sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

async function bytes(v: FormDataEntryValue | null): Promise<Uint8Array | null | false> {
  if (!v || typeof v === "string") return null;
  if (v.size === 0) return null;
  if (v.size > APP_LIMITS.fileBytes) return false;
  return new Uint8Array(await v.arrayBuffer());
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const len = Number(req.headers.get("content-length") || 0);
  if (!len || len > APP_LIMITS.requestBytes) return fail(413, "사진 용량 초과");
  const me = await currentUser();
  if (!me) return fail(401, "로그인 필요");
  if (!me.nickname) return fail(403, "가입 먼저");
  { const blocked = await banBlock(me?.id); if (blocked) return blocked; } // 이용 정지 (2026-12-02)
  let form: FormData;
  try { form = await req.formData(); } catch { return fail(400, "잘못된 요청"); }
  const v = validateApp(Object.fromEntries(["name", "tagline", "category", "url", "body", "platforms"].map((k) => [k, form.get(k)])));
  if (!v.ok) return fail(400, v.error);
  const icon = await bytes(form.get("icon"));
  const shotsRaw = form.getAll("shots");
  if (shotsRaw.length > APP_LIMITS.shots) return fail(400, `사진은 ${APP_LIMITS.shots}장까지`);
  const shots: Uint8Array[] = [];
  for (const s of shotsRaw) {
    const b = await bytes(s);
    if (b === false) return fail(413, "사진 용량 초과");
    if (b) shots.push(b);
  }
  if (icon === false) return fail(413, "아이콘 용량 초과");
  const key = `app:${me.id}`;
  if (!allow(key, 1, 60_000)) return fail(429, "1분에 1개");
  if (v.value.url) {
    const link = await checkLink(v.value.url); // 단축 주소·내려받기·내부망·위험 목록 거절. 사이트가 봇을 막아 확인 못 한 것은 통과(매일 다시 봄)
    if (link.ok === false) { refund(key); return fail(400, link.reason); }
  }
  try {
    if ((await appsToday(me.id)) >= APP_LIMITS.perDay) return fail(429, `하루 ${APP_LIMITS.perDay}개까지`);
    const r = await saveApp(me.id, v.value, icon, shots);
    if ("error" in r) { refund(key); return r.error === "image" ? fail(400, "PNG·JPG·WebP 그림만") : fail(503, "저장 실패"); }
    return NextResponse.json({ id: r.id });
  } catch {
    refund(key); // 실패한 등록은 1분 한도에 안 셈
    return fail(503, "저장 실패");
  }
}

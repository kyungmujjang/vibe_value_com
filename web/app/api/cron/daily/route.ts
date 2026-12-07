// 매일 예약 작업 (Vercel Cron, web/vercel.json) (2026-11-29):
// 1) 앱 링크 다시 확인 — 오래 확인 안 한 순으로 하루 30개, 걸리면 링크(열기 버튼)만 숨김 (등록 땐 멀쩡하다가 나중에 주소가 팔려 바뀌는 경우)
// 2) DB를 한 번 읽어 Supabase 무료 프로젝트가 오래 안 쓰여 멈추는 것을 막음
// Vercel이 보내는 Authorization: Bearer CRON_SECRET 이 맞을 때만.
import { NextResponse, type NextRequest } from "next/server";
import { checkLink } from "@/lib/linkCheck";
import { refreshRepos } from "@/lib/repoStore";

export const maxDuration = 60;
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const PER_DAY = 30;

export async function GET(req: NextRequest) {
  const want = process.env.CRON_SECRET;
  if (!want || req.headers.get("authorization") !== `Bearer ${want}`) return new NextResponse("Not Found", { status: 404 });
  const h = { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" };
  const res = await fetch(`${URL_}/rest/v1/apps?select=post_id,url&url=not.is.null&link_hidden=eq.false&order=link_checked_at.asc.nullsfirst&limit=${PER_DAY}`,
    { headers: h, cache: "no-store" });
  if (!res.ok) return NextResponse.json({ ok: false }, { status: 502 });
  const apps = (await res.json()) as { post_id: number; url: string }[];
  let hidden = 0;
  for (let i = 0; i < apps.length; i += 5) {
    await Promise.all(apps.slice(i, i + 5).map(async (a) => {
      const v = await checkLink(a.url);
      const patch: Record<string, unknown> = { link_checked_at: new Date().toISOString() };
      if (v.ok === false) { patch.link_hidden = true; hidden++; }
      await fetch(`${URL_}/rest/v1/apps?post_id=eq.${a.post_id}`, { method: "PATCH", headers: h, body: JSON.stringify(patch), cache: "no-store" });
    }));
  }
  const repos = await refreshRepos(PER_DAY).catch(() => 0); // 3) Agent Skills 글의 GitHub 별 수·라이선스 다시 받기 (2026-12-07)
  return NextResponse.json({ ok: true, checked: apps.length, hidden, repos });
}

// 운영자: 첫 화면 배너 1번 바꾸기 (2026-12-02). 운영자만, 같은 사이트 요청만.
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { saveBannerFirst } from "@/lib/banner";
import { isBannerKey } from "@/lib/bannerText";
import { isAdmin, sameOrigin } from "@/lib/session";
import { readJson } from "@/lib/visitor";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const me = await currentUser();
  if (!me || !isAdmin(me.nickname)) return fail(404, "없음");
  const b = await readJson(req);
  if (!isBannerKey(b?.first)) return fail(400, "잘못된 배너");
  if (!(await saveBannerFirst(b.first))) return fail(503, "실패");
  revalidateTag("site-banner", { expire: 0 });
  return NextResponse.json({ ok: true });
}

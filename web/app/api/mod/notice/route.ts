// 운영자: 사이트 알림 띠 저장·켜기·끄기 (2026-12-02). 운영자만, 같은 사이트 요청만.
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { checkNotice, saveNotice } from "@/lib/notice";
import { isAdmin, sameOrigin } from "@/lib/session";
import { readJson } from "@/lib/visitor";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const me = await currentUser();
  if (!me || !isAdmin(me.nickname)) return fail(404, "없음");
  const b = await readJson(req);
  const n = checkNotice(b?.text, b?.link);
  if (!n) return fail(400, "120자 이내 · 링크는 /로 시작");
  const on = b?.enabled === true;
  if (on && !n.text) return fail(400, "알림 글 필요");
  if (!(await saveNotice({ ...n, enabled: on }))) return fail(503, "실패");
  revalidateTag("site-notice", { expire: 0 }); // 켜기·끄기가 바로 보이게 (기본 "max"는 옛 값을 한 번 더 보여 줌)
  return NextResponse.json({ ok: true });
}

// 앱 주인 인증 (2026-11-29): {action:"start"} 인증 글자 받기, {action:"check"} 사이트에서 글자 확인 + 등급 저장(다시 점검도 이것).
// 글쓴이만, 같은 사이트 요청만. 확인은 남의 사이트에 요청을 보내므로 글마다 하루 5번 + 20초에 1번.
import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { startClaim, verifyAndGrade } from "@/lib/ownership";
import { sameOrigin } from "@/lib/session";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return fail(403, "잘못된 요청");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return fail(404, "글 없음");
  const me = await currentUser();
  if (!me?.nickname) return fail(401, "로그인 필요");
  const body = await req.json().catch(() => ({}));
  try {
    if (body.action === "start") {
      if (!allow(`vs:${me.id}`, 10, 60_000)) return fail(429, "잠시 뒤 다시");
      const c = await startClaim(id, me.id);
      return c ? NextResponse.json(c) : fail(403, "직접 만든 프로젝트 주소가 있는 내 글만");
    }
    if (body.action === "check") {
      if (!allow(`vc:${id}`, 1, 20_000)) return fail(429, "잠시 뒤 다시");
      const ok = await bumpLimit(`own:${id}`, 5);
      if (ok === false) return fail(429, "오늘 확인 5번 다 씀");
      const r = await verifyAndGrade(id, me.id);
      if (r.status === "not-found") return fail(400, "인증 글자를 못 찾음");
      if (r.status === "no-claim") return fail(400, "인증 글자부터 받기");
      if (r.status === "no-app") return fail(403, "직접 만든 프로젝트 주소가 있는 내 글만");
      if (r.status === "scan-failed") return fail(502, "점검 실패");
      return NextResponse.json(r);
    }
    return fail(400, "잘못된 요청");
  } catch {
    return fail(503, "잠시 뒤 다시");
  }
}

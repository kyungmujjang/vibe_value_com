import { NextResponse, type NextRequest } from "next/server";
import { createProfile, currentUser, deleteAccount, signOut } from "@/lib/auth";
import { COOKIE, TERMS_VERSION, checkAgree, checkNickname, sameOrigin } from "@/lib/session";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return NextResponse.json({ error: "잘못된 요청" }, { status: 403 });
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "로그인 필요" }, { status: 401 });
  if (me.nickname) return NextResponse.json({ error: "이미 정함" }, { status: 409 });
  const body = await req.json().catch(() => ({}));
  const nick = checkNickname((body as { nickname?: unknown }).nickname);
  if (!nick.ok) return NextResponse.json({ error: nick.error }, { status: 400 });
  if (!checkAgree((body as { agree?: unknown }).agree)) return NextResponse.json({ error: "필수 동의 필요" }, { status: 400 });
  try {
    const r = await createProfile(me.id, nick.value, TERMS_VERSION);
    if (r === "taken") return NextResponse.json({ error: "이미 있는 닉네임" }, { status: 409 });
    if (r === "error") return NextResponse.json({ error: "저장 실패" }, { status: 503 });
  } catch {
    return NextResponse.json({ error: "저장 실패" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}

/** 회원 탈퇴 (2026-12-01, 개인정보보호법 38조④: 가입보다 어렵지 않게 화면에서 바로). 글·댓글·사진은 남고 작성자만 "탈퇴". */
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return NextResponse.json({ error: "잘못된 요청" }, { status: 403 });
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "로그인 필요" }, { status: 401 });
  const access = req.cookies.get(COOKIE.access)?.value;
  if (access) await signOut(access);
  if (!(await deleteAccount(me.id))) return NextResponse.json({ error: "실패" }, { status: 503 });
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE.access);
  res.cookies.delete(COOKIE.refresh);
  return res;
}

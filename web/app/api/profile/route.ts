import { NextResponse, type NextRequest } from "next/server";
import { banBlock } from "@/lib/ban";
import { changeNickname, createProfile, currentUser, deleteAccount, keepNicknameOnLeave, signOut } from "@/lib/auth";
import { COOKIE, TERMS_VERSION, adminSignupAllowed, checkAgree, checkNickname, isAdmin, sameOrigin } from "@/lib/session";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return NextResponse.json({ error: "잘못된 요청" }, { status: 403 });
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "로그인 필요" }, { status: 401 });
  if (me.nickname) return NextResponse.json({ error: "이미 정함" }, { status: 409 });
  // 이메일 필수 (2026-12-02 사용자): 유출 통지 등 꼭 필요한 알림을 보낼 곳. 카카오에서 이메일 제공을 거절한 계정은 가입 안 됨
  if (!me.hasEmail) return NextResponse.json({ error: "이메일 제공 동의 필요" }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const raw = (body as { nickname?: unknown }).nickname;
  const want = typeof raw === "string" ? raw.trim() : "";
  // 운영자 닉네임(ADMIN_NICKNAMES)은 운영자 이메일(ADMIN_EMAILS) 계정만 — 그 경우엔 "운영자" 같은 막힌 말도 허용 (2026-12-02)
  if (!adminSignupAllowed(want, me.email)) return NextResponse.json({ error: "쓸 수 없는 닉네임" }, { status: 400 });
  const nick = checkNickname(raw, isAdmin(want));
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

/** 닉네임 바꾸기 (2026-12-01): 30일에 한 번. 운영자 닉네임으로는 못 바꾸고, 운영자는 화면에서 못 바꿈(ADMIN_NICKNAMES와 같이 바꿔야 함). */
export async function PATCH(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return NextResponse.json({ error: "잘못된 요청" }, { status: 403 });
  const me = await currentUser();
  if (!me?.nickname) return NextResponse.json({ error: "로그인 필요" }, { status: 401 });
  if (isAdmin(me.nickname)) return NextResponse.json({ error: "운영자는 못 바꿈" }, { status: 403 });
  { const blocked = await banBlock(me?.id); if (blocked) return blocked; } // 이용 정지 (2026-12-02)

  const body = await req.json().catch(() => ({}));
  const nick = checkNickname((body as { nickname?: unknown }).nickname);
  if (!nick.ok) return NextResponse.json({ error: nick.error }, { status: 400 });
  if (isAdmin(nick.value)) return NextResponse.json({ error: "쓸 수 없는 닉네임" }, { status: 400 });
  if (nick.value === me.nickname) return NextResponse.json({ error: "지금 닉네임과 같음" }, { status: 400 });
  try {
    const r = await changeNickname(me.id, nick.value);
    if (r === "taken") return NextResponse.json({ error: "이미 있는 닉네임" }, { status: 409 });
    if (r === "wait") return NextResponse.json({ error: "30일에 한 번만" }, { status: 429 });
    if (r === "error") return NextResponse.json({ error: "저장 실패" }, { status: 503 });
  } catch {
    return NextResponse.json({ error: "저장 실패" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}

/** 회원 탈퇴 (2026-12-01, 개인정보보호법 38조④: 가입보다 어렵지 않게 화면에서 바로). 글·댓글·사진은 남고, 작성자 닉네임도 남음(+"탈퇴" 표시, 2026-12-02). */
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"))) return NextResponse.json({ error: "잘못된 요청" }, { status: 403 });
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "로그인 필요" }, { status: 401 });
  // 남는 글·댓글에 닉네임을 적어 두고 닉네임을 30일 묶음 — 실패하면 탈퇴하지 않음 (다시 누르게)
  if (me.nickname && !(await keepNicknameOnLeave(me.id, me.nickname))) return NextResponse.json({ error: "실패" }, { status: 503 });
  const access = req.cookies.get(COOKIE.access)?.value;
  if (access) await signOut(access);
  if (!(await deleteAccount(me.id))) return NextResponse.json({ error: "실패" }, { status: 503 });
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE.access);
  res.cookies.delete(COOKIE.refresh);
  return res;
}

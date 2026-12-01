// 내 정보 (2026-12-01): 닉네임 바꾸기(30일에 한 번) + 회원 탈퇴. 내 글·댓글은 왼쪽 목록 "내 게시물"(`/mine`).
// 탈퇴는 가입처럼 화면에서 바로(개인정보보호법 38조④): "회원 탈퇴" → 안내 펼침(~ㅂ니다체) → 확인 칸 → "탈퇴". 글·댓글을 한꺼번에 지우는 단추는 두지 않음(사용자 결정).
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import LoginMethods from "@/components/LoginMethods";
import NicknameChange from "@/components/NicknameChange";
import WithdrawButton from "@/components/WithdrawButton";
import { currentUser, listIdentities, nicknameChangedAt } from "@/lib/auth";
import { COOKIE, PROVIDERS, enabledProviders, isAdmin, nextNickChange, passwordLoginEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 정보 · VIBEL", robots: { index: false } };

export default async function Me({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const me = await currentUser();
  if (!me) redirect("/login?next=/me");
  const next = me.nickname ? nextNickChange(await nicknameChangedAt(me.id)) : null;
  // 다음에 바꿀 수 있는 날 (한국 시간 "12월 31일")
  // 로그인 수단 (2026-12-01): 이메일·비밀번호는 이메일로 가입한 사람만 보임(여기서 새로 만들지 않음), 소셜은 켜 둔 공급자 모두
  const ids = (await listIdentities((await cookies()).get(COOKIE.access)?.value || "")) ?? [];
  const idOf = (p: string) => ids.find((i) => i.provider === p)?.identity_id ?? null;
  const rows = [
    ...(idOf("email") ? [{ provider: "email", name: "이메일·비밀번호", identityId: idOf("email"), canLink: false }] : []),
    ...enabledProviders().map((p) => ({ provider: p, name: PROVIDERS[p], identityId: idOf(p), canLink: true })),
  ];
  const linkFailed = (await searchParams).link === "fail";
  const until = next ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }).format(next) : null;
  return (
    <div className="wrap layout">
      <main className="main doc me" style={{ maxWidth: 560, margin: "0 auto" }}>
        <div className="boardHead"><h1>내 정보</h1></div>
        <p>닉네임 <b>{me.nickname ?? "가입 안 마침"}</b></p>
        {me.nickname && <NicknameChange current={me.nickname} until={until} locked={isAdmin(me.nickname)} />}
        <h2>로그인 수단</h2>
        <LoginMethods rows={rows} linkFailed={linkFailed} />
        {idOf("email") && passwordLoginEnabled() && <p className="small"><Link href="/reset">비밀번호 바꾸기</Link></p>}
        <h2 id="leave">회원 탈퇴</h2>
        <WithdrawButton />
      </main>
    </div>
  );
}

// 내 정보 (2026-12-01): 닉네임 바꾸기(30일에 한 번) + 회원 탈퇴. 내 글·댓글은 왼쪽 목록 "내 게시물"(`/mine`).
// 탈퇴는 가입처럼 화면에서 바로(개인정보보호법 38조④): "회원 탈퇴" → 안내 펼침(~ㅂ니다체) → 확인 칸 → "탈퇴". 글·댓글을 한꺼번에 지우는 단추는 두지 않음(사용자 결정).
import { redirect } from "next/navigation";
import NicknameChange from "@/components/NicknameChange";
import WithdrawButton from "@/components/WithdrawButton";
import { currentUser, nicknameChangedAt } from "@/lib/auth";
import { isAdmin, nextNickChange } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 정보 · VIBEL", robots: { index: false } };

export default async function Me() {
  const me = await currentUser();
  if (!me) redirect("/login?next=/me");
  const next = me.nickname ? nextNickChange(await nicknameChangedAt(me.id)) : null;
  // 다음에 바꿀 수 있는 날 (한국 시간 "12월 31일")
  const until = next ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }).format(next) : null;
  return (
    <div className="wrap layout">
      <main className="main doc me" style={{ maxWidth: 560, margin: "0 auto" }}>
        <div className="boardHead"><h1>내 정보</h1></div>
        <p>닉네임 <b>{me.nickname ?? "가입 안 마침"}</b></p>
        {me.nickname && <NicknameChange current={me.nickname} until={until} locked={isAdmin(me.nickname)} />}
        <h2 id="leave">회원 탈퇴</h2>
        <WithdrawButton />
      </main>
    </div>
  );
}

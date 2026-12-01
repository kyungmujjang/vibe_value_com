// 내 정보 (2026-12-01): 닉네임 바꾸기(30일에 한 번) + 회원 탈퇴. 탈퇴는 가입처럼 화면에서 바로(개인정보보호법 38조④).
import Link from "next/link";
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
      <main className="main doc" style={{ maxWidth: 520, margin: "0 auto" }}>
        <div className="boardHead"><h1>내 정보</h1></div>
        <p>닉네임 <b>{me.nickname ?? "가입 안 마침"}</b></p>
        {me.nickname && <NicknameChange current={me.nickname} until={until} locked={isAdmin(me.nickname)} />}
        <h2>회원 탈퇴</h2>
        <ul>
          <li>로그인 계정·닉네임·이메일 바로 삭제</li>
          <li><b>쓴 글·댓글·사진은 남음</b> (작성자 &ldquo;탈퇴&rdquo; 표시) — 지우려면 탈퇴 전에 직접 삭제</li>
          <li>탈퇴 뒤에는 남은 글을 본인 것으로 확인할 수 없어 삭제 요청 불가</li>
          <li>로그인 기록(시각·접속 IP)은 180일 뒤 삭제 (<Link href="/privacy#p2">개인정보처리방침 2번</Link>)</li>
        </ul>
        <WithdrawButton />
      </main>
    </div>
  );
}

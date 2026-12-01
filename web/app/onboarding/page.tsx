import Link from "next/link";
import { redirect } from "next/navigation";
import NicknameForm from "@/components/NicknameForm";
import { currentUser } from "@/lib/auth";
import { safeNext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const me = await currentUser();
  if (!me) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (me.nickname) redirect(next);
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>회원가입</h1></div>
        {me.hasEmail ? <NicknameForm next={next} /> : (
          // 이메일 필수 (2026-12-02 사용자): 카카오에서 이메일 제공을 거절한 계정. 다시 동의하거나 다른 방법으로
          <div className="box" style={{ marginTop: 14 }}>
            <b>이메일 제공 동의 필요</b>
            <span className="small">유출 통지 등 꼭 필요한 알림을 보낼 곳 · 광고 메일 없음</span>
            <a href={`/auth/login?provider=kakao&ask=email&next=${encodeURIComponent(next)}`} className="btn login-kakao" style={{ minHeight: 48 }}>카카오 이메일 동의하고 다시 로그인</a>
            <Link href="/signup" className="btn ghost" style={{ minHeight: 44 }}>다른 방법으로 가입</Link>
          </div>
        )}
      </main>
    </div>
  );
}

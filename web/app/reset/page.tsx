// 새 비밀번호 (2026-12-01): 재설정 메일 링크로 로그인한 뒤, 또는 이메일 회원이 "내 정보"에서.
import { notFound, redirect } from "next/navigation";
import { PasswordForm } from "@/components/EmailAuth";
import { currentUser } from "@/lib/auth";
import { passwordLoginEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "새 비밀번호 · VIBEL", robots: { index: false } };

export default async function Reset() {
  if (!passwordLoginEnabled()) notFound();
  const me = await currentUser();
  if (!me) redirect("/forgot");
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>새 비밀번호</h1></div>
        <div className="box" style={{ marginTop: 14 }}>
          <PasswordForm next={me.nickname ? "/me" : "/onboarding"} />
        </div>
      </main>
    </div>
  );
}

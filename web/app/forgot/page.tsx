// 비밀번호 찾기 (2026-12-01): 재설정 메일 → 같은 브라우저에서 링크 → /reset
import Link from "next/link";
import { notFound } from "next/navigation";
import { ForgotForm } from "@/components/EmailAuth";
import { passwordLoginEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "비밀번호 찾기 · VIBEL", robots: { index: false } };

export default async function Forgot({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (!passwordLoginEnabled()) notFound();
  const sp = await searchParams;
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>비밀번호 찾기</h1></div>
        <div className="box" style={{ marginTop: 14 }}>
          <ForgotForm siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} expired={!!sp.expired} />
        </div>
        <p className="small auth-links"><Link href="/login">로그인</Link></p>
      </main>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { BrandIcon, BrandName } from "@/components/BrandMark";
import { EmailLogin } from "@/components/EmailAuth";
import { enabledProviders, passwordLoginEnabled, safeNext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; verified?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const me = await currentUser();
  if (me) redirect(me.nickname ? next : `/onboarding?next=${encodeURIComponent(next)}`);
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>로그인</h1></div>
        <div className="box" style={{ marginTop: 14 }}>
          {sp.verified && <b>이메일 인증 완료 · 로그인</b>}
          {enabledProviders().map((p) => (
            <Link key={p} href={`/auth/login?provider=${p}&next=${encodeURIComponent(next)}`} className={`btn login-${p}`} style={{ minHeight: 48, fontSize: 15 }}>
              <BrandIcon brand={p} /><span><BrandName brand={p} />로 로그인</span>
            </Link>
          ))}
          {sp.error && <span className="err" role="alert">로그인 실패 · 다시 시도</span>}
          {/* 이메일·비밀번호 (2026-12-01, PASSWORD_LOGIN=1일 때만) */}
          {passwordLoginEnabled() && <>
            <div className="or-line">또는</div>
            <EmailLogin siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} next={next} />
          </>}
        </div>
        <p className="small auth-links">
          <Link href="/signup">회원가입</Link>
          {passwordLoginEnabled() && <Link href="/forgot">비밀번호 찾기</Link>}
        </p>
      </main>
    </div>
  );
}

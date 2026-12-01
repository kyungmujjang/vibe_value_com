import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { BrandIcon, BrandName } from "@/components/BrandMark";
import { EmailSignup } from "@/components/EmailAuth";
import { enabledProviders, passwordLoginEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";

// 회원가입: 공급자 계정 또는 이메일(인증 메일 → 로그인)로 시작 → /onboarding(닉네임 + 필수 동의)에서 가입 끝
export default async function Signup() {
  const me = await currentUser();
  if (me) redirect(me.nickname ? "/" : "/onboarding");
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>회원가입</h1></div>
        <div className="box" style={{ marginTop: 14 }}>
          {enabledProviders().map((p) => (
            <Link key={p} href={`/auth/login?provider=${p}&next=%2F`} className={`btn login-${p}`} style={{ minHeight: 48, fontSize: 15 }}>
              <BrandIcon brand={p} /><span><BrandName brand={p} />로 시작</span>
            </Link>
          ))}
          {passwordLoginEnabled() && <>
            <div className="or-line">또는</div>
            <EmailSignup siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} />
          </>}
        </div>
        <p className="small" style={{ textAlign: "center" }}><Link href="/login">로그인</Link></p>
      </main>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { PROVIDERS, enabledProviders, safeNext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const me = await currentUser();
  if (me) redirect(me.nickname ? next : `/onboarding?next=${encodeURIComponent(next)}`);
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>로그인</h1></div>
        <div className="box" style={{ marginTop: 14 }}>
          {enabledProviders().map((p) => [p, PROVIDERS[p]] as const).map(([p, name]) => (
            <Link key={p} href={`/auth/login?provider=${p}&next=${encodeURIComponent(next)}`} className={`btn login-${p}`} style={{ minHeight: 48, fontSize: 15 }}>
              {name}로 로그인
            </Link>
          ))}
          {sp.error && <span className="err" role="alert">로그인 실패 · 다시 시도</span>}
        </div>
        <p className="small" style={{ textAlign: "center" }}><Link href="/signup">회원가입</Link></p>
      </main>
    </div>
  );
}

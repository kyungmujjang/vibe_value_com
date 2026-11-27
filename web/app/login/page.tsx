import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { PROVIDERS, safeNext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await currentUser()) redirect(next);
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>로그인</h1><span className="small">글쓰기·점수 글·기록 저장</span></div>
        <div className="box" style={{ marginTop: 14 }}>
          {Object.entries(PROVIDERS).map(([p, name]) => (
            <Link key={p} href={`/auth/login?provider=${p}&next=${encodeURIComponent(next)}`} className={`btn login-${p}`} style={{ minHeight: 48, fontSize: 15 }}>
              {name}로 로그인
            </Link>
          ))}
          <span className="small">화면에 쓰는 것: 닉네임만 · 로그인 기록: 계정 식별자·이메일 · <Link href="/privacy">개인정보처리방침</Link></span>
          {sp.error && <span className="err" role="alert">로그인 실패 · 다시 시도</span>}
        </div>
      </main>
    </div>
  );
}

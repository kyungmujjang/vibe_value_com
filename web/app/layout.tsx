import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { loginEnabled } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "VIBEL",
  description: "바이브 코딩 커뮤니티 · 바이브 코딩할 때 놓치기 쉬운 18가지, 몇 초 만에 점수",
  openGraph: { title: "VIBEL", description: "바이브 코딩 커뮤니티 · 내 프로그램 점검", type: "website" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await currentUser();
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Noto+Sans+KR:wght@400;500;700;900&family=Orbitron:wght@900&display=swap"
        />
      </head>
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="logo" aria-label="VIBEL 메인">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0H24L0 24Z" fill="#B0244A" /><path d="M24 0V24H0Z" fill="#FFC72C" /></svg>
              VIBEL
            </Link>
            <nav className="nav" aria-label="게시판">
              <Link href="/">메인</Link>
              <Link href="/?tab=score">점수판</Link>
              <Link href="/?tab=question">질문</Link>
              <Link href="/score">점검</Link>
            </nav>
            {me ? (
              <form action="/auth/logout" method="post" className="auth">
                {me.nickname ? <span className="login">{me.nickname}</span> : <Link href="/onboarding" className="login">가입 마치기</Link>}
                <button type="submit" className="login" style={{ background: "none", border: "none", cursor: "pointer", font: "inherit", fontSize: 13 }}>로그아웃</button>
              </form>
            ) : loginEnabled() ? (
              <span className="auth">
                <Link href="/login" className="login">로그인</Link>
                <Link href="/signup" className="login">회원가입</Link>
              </span>
            ) : null}
          </div>
        </header>
        {children}
        <footer className="foot">
          <div className="wrap">
            <Link href="/terms">이용약관</Link>
            <Link href="/privacy"><b>개인정보처리방침</b></Link>
            <Link href="/rules">운영원칙</Link>
            <span>© VIBEL</span>
          </div>
        </footer>
      </body>
    </html>
  );
}

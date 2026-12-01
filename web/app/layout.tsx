import type { Metadata, Viewport } from "next";
import Link from "next/link";
import ViewToggle from "@/components/ViewToggle";
import NavLinks from "@/components/NavLinks";
import { MemberProvider } from "@/components/Member";
import { currentUser } from "@/lib/auth";
import { activeNotice } from "@/lib/notice";
import { activeBan } from "@/lib/ban";
import { banUntilLabel } from "@/lib/banText";
import { isAdmin, loginEnabled } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  // 대표 주소 (2026-12-01 도메인 구매, Vercel 권장대로 www가 대표 — vibellonia.com은 Vercel이 www로 넘김). 공유 미리보기 등 절대 주소의 기준
  metadataBase: new URL("https://www.vibellonia.com"),
  title: "VIBEL",
  description: "바이브 코딩 커뮤니티 · 내 프로그램 성적표",
  openGraph: { title: "VIBEL", description: "바이브 코딩 커뮤니티 · 내 프로그램 성적표", type: "website" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await currentUser();
  const notice = await activeNotice();
  const ban = me?.nickname ? await activeBan(me.id) : null; // 이용 정지 중이면 맨 위에 끝나는 때·사유 (2026-12-02)
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=Orbitron:wght@900&display=swap"
        />
      </head>
      <body>
        {ban && <Link href="/rules" className="ban-bar">이용 정지 · {banUntilLabel(ban.until)} · {ban.reason}</Link>}
        {/* 사이트 알림 띠 (2026-12-02): 운영 화면에서 켜고 끔 */}
        {notice && (notice.link
          ? <Link href={notice.link} className="site-notice">{notice.text}</Link>
          : <div className="site-notice" role="status">{notice.text}</div>)}
        <header className="top">
          <div className="wrap">
            <Link href="/" className="logo" aria-label="VIBEL 메인">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0H24L0 24Z" fill="#B0244A" /><path d="M24 0V24H0Z" fill="#FFC72C" /></svg>
              VIBEL
            </Link>
            <NavLinks />
            {me?.nickname ? (
              <form action="/auth/logout" method="post" className="auth">
                {isAdmin(me.nickname) && <Link href="/reports" className="login">운영</Link>}
                <Link href="/me" className="login">{me.nickname}</Link>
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
        <MemberProvider member={Boolean(me?.nickname)}>{children}</MemberProvider>
        <footer className="foot">
          <div className="wrap">
            <ViewToggle />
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

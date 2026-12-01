"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// 머리글 주 메뉴 (2026-12-01 사용자 결정): "프로젝트" 바로가기는 뺌(왼쪽 게시판 목록에 있음),
// "성적표"는 성적표 카드와 같은 모양(짙은 버건디 + 금테 + 반짝이)의 눈에 띄는 단추로.
export default function NavLinks() {
  const path = usePathname() || "/";
  const on = path === "/score" || path.startsWith("/score/");
  return (
    <nav className="nav" aria-label="주 메뉴">
      <Link href="/score" className={`nav-score${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c.9 6.4 5 10.6 12 12-7 1.4-11.1 5.6-12 12-.9-6.4-5-10.6-12-12C7 10.6 11.1 6.4 12 0z" /></svg>
        성적표
      </Link>
    </nav>
  );
}

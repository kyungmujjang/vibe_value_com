"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// 머리글 주 메뉴: 지금 있는 곳을 표시 (2026-11-30, 글자만 진하게 — 색 안 씀).
const ITEMS = [
  { href: "/apps", label: "프로젝트" },
  { href: "/score", label: "성적표" },
];

export default function NavLinks() {
  const path = usePathname() || "/";
  return (
    <nav className="nav" aria-label="주 메뉴">
      {ITEMS.map((it) => {
        const on = path === it.href || path.startsWith(it.href + "/");
        return <Link key={it.href} href={it.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{it.label}</Link>;
      })}
    </nav>
  );
}

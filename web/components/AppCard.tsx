import Link from "next/link";
import { ownerVerified, type AppRow } from "@/lib/db";
import { imageUrl } from "@/lib/app";
import { Banana } from "./VoteIcons";

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

/** 앱 아이콘 (없으면 이름 첫 글자, 자동화 카테고리는 터미널 그림 — 화면 없는 매크로·스크립트, 2026-12-01). */
export function AppIcon({ path, name, size = 56, category }: { path: string | null; name: string; size?: number; category?: string }) {
  const src = imageUrl(BASE, path);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="app-ic" src={src} alt="" width={size} height={size} loading="lazy" style={{ width: size, height: size }} />;
  }
  if (category === "자동화") {
    return (
      <span className="app-ic app-ic-term" style={{ width: size, height: size }} aria-hidden="true">
        <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55}><path d="M5 7l5 5-5 5M12 17h7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    );
  }
  return <span className="app-ic app-ic-none" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">{[...name][0]}</span>;
}

export default function AppCard({ a }: { a: AppRow }) {
  return (
    <Link href={`/p/${a.id}`} className="app-card">
      <AppIcon path={a.app.icon} name={a.title} category={a.app.category} />
      <span className="app-t">
        <span className="app-name">{a.title}</span>
        <span className="app-line">{a.app.tagline}</span>
        <span className="app-meta">
          <span>{a.app.category}</span>
          {a.app.platforms?.length ? <span className="app-plat">{a.app.platforms.join(" · ")}</span> : null}{/* 2026-12-07 사용자: 플랫폼 표시만 */}
          {ownerVerified(a.app, a.card) ? <span className="app-verified">주인 인증</span> : <span className="app-intro">소개</span>}{/* 2026-12-07 사용자: 인증 안 했으면 "소개" */}
          <span className="up" aria-label={`추천 ${a.up}`}><Banana size={14} />{a.up}</span>
        </span>
      </span>
    </Link>
  );
}

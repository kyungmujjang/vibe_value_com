import Link from "next/link";
import { ownerVerified, type AppRow } from "@/lib/db";
import { imageUrl } from "@/lib/app";
import { Banana } from "./VoteIcons";

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

/** 앱 아이콘 (없으면 이름 첫 글자). */
export function AppIcon({ path, name, size = 56 }: { path: string | null; name: string; size?: number }) {
  const src = imageUrl(BASE, path);
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="app-ic" src={src} alt="" width={size} height={size} loading="lazy" style={{ width: size, height: size }} />
    : <span className="app-ic app-ic-none" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">{[...name][0]}</span>;
}

export default function AppCard({ a }: { a: AppRow }) {
  return (
    <Link href={`/p/${a.id}`} className="app-card">
      <AppIcon path={a.app.icon} name={a.title} />
      <span className="app-t">
        <span className="app-name">{a.title}</span>
        <span className="app-line">{a.app.tagline}</span>
        <span className="app-meta">
          <span>{a.app.category}</span>
          {ownerVerified(a.app, a.card) && <span className="app-verified">주인 인증</span>}
          <span className="up" aria-label={`추천 ${a.up}`}><Banana size={14} />{a.up}</span>
        </span>
      </span>
    </Link>
  );
}

// 앱 게시판 (2026-11-29, 점수판 자리). 회원이 자기 앱을 등록 — 아이콘·사진·설명·카테고리.
import Link from "next/link";
import AppCard from "@/components/AppCard";
import { CATEGORIES } from "@/lib/app";
import { configured, listApps, APPS_PAGE, type AppRow } from "@/lib/db";
import { writeEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Apps({ searchParams }: { searchParams: Promise<{ c?: string; sort?: string; page?: string }> }) {
  const sp = await searchParams;
  const category = (CATEGORIES as readonly string[]).includes(sp.c || "") ? sp.c : undefined;
  const sort = sp.sort === "best" ? "best" : "new";
  const page = Math.min(1000, Math.max(1, Number(sp.page) || 1));
  const href = (more: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const all = { c: category, sort: sort === "best" ? "best" : undefined, ...more };
    for (const [k, v] of Object.entries(all)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/apps?${s}` : "/apps";
  };
  let apps: AppRow[] = [];
  let failed = !configured();
  if (!failed) {
    try { apps = await listApps({ page, category, sort }); } catch { failed = true; }
  }
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 900, margin: "0 auto" }}>
        <div className="boardHead">
          <h1>앱</h1>
          <nav className="tabs" aria-label="정렬">
            <Link href={href({ sort: undefined, page: undefined })} className={sort === "new" ? "on" : ""}>새 앱</Link>
            <Link href={href({ sort: "best", page: undefined })} className={sort === "best" ? "on" : ""}>추천순</Link>
          </nav>
          <span style={{ flex: 1 }} />
          {writeEnabled() && <Link href="/apps/new" className="btn">앱 등록</Link>}
        </div>
        <nav className="cats" aria-label="카테고리">
          <Link href={href({ c: undefined, page: undefined })} className={!category ? "on" : ""}>전체</Link>
          {CATEGORIES.map((c) => <Link key={c} href={href({ c, page: undefined })} className={category === c ? "on" : ""}>{c}</Link>)}
        </nav>
        {failed && <p className="empty">앱을 불러오지 못함</p>}
        {!failed && apps.length === 0 && <p className="empty">앱 없음</p>}
        <div className="app-grid">{apps.map((a) => <AppCard key={a.id} a={a} />)}</div>
        <nav className="pager" aria-label="쪽">
          {page > 1 && <Link href={href({ page: String(page - 1) })}>이전</Link>}
          <Link href="#" className="on" aria-current="page">{page}</Link>
          {apps.length >= APPS_PAGE && <Link href={href({ page: String(page + 1) })}>다음</Link>}
        </nav>
      </main>
    </div>
  );
}

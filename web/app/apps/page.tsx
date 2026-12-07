// 프로젝트 게시판 (2026-11-29 앱 게시판, 2026-11-30 화면 이름 "프로젝트"). 회원이 만든 것을 등록 — 아이콘·사진·설명·카테고리.
// 카테고리는 왼쪽 게시판 목록의 "프로젝트" 아래로 펼쳐짐(휴대폰은 ☰ 서랍).
import { myBan } from "@/lib/ban"; // 정지 중이면 글쓰기 단추 숨김 (2026-12-02)
import Link from "next/link";
import AppCard from "@/components/AppCard";
import BoardNav, { BoardMenuButton } from "@/components/BoardNav";
import { CATEGORIES } from "@/lib/app";
import { APPS_BOARD } from "@/lib/boards";
import { configured, listApps, listNotices, APPS_PAGE, type AppRow, type PostRow as Row } from "@/lib/db";
import PostRow from "@/components/PostRow";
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
  let notices: Row[] = [];
  let failed = !configured();
  if (!failed) {
    try { apps = await listApps({ page, category, sort }); } catch { failed = true; }
    // 프로젝트 게시판 공지 (2026-12-02 사용자: 게시판마다 공지) — 첫 쪽 맨 위. 못 읽어도 목록은 그대로
    if (page === 1) try { notices = await listNotices("앱"); } catch { /* 공지만 빠짐 */ }
  }
  return (
    <div className="wrap layout board">
      <BoardNav current="apps" sub={category} />
      <main className="main">
        <div className="boardHead">
          <BoardMenuButton />
          <h1>{category ?? APPS_BOARD}</h1>
          <nav className="tabs" aria-label="정렬">
            <Link href={href({ sort: undefined, page: undefined })} className={sort === "new" ? "on" : ""}>최신</Link>
            <Link href={href({ sort: "best", page: undefined })} className={sort === "best" ? "on" : ""}>추천순</Link>
          </nav>
          <span style={{ flex: 1 }} />
          {writeEnabled() && !(await myBan()) && <Link href="/apps/new" className="btn">글쓰기</Link>}
        </div>
        {notices.length > 0 && <div className="app-notices">{notices.map((p) => <PostRow key={p.id} p={p} pinned />)}</div>}
        {failed && <p className="empty">앱을 불러오지 못함</p>}
        {!failed && apps.length === 0 && <p className="empty">글 없음</p>}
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

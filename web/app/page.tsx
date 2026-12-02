import Link from "next/link";
import BoardNav, { BoardMenuButton } from "@/components/BoardNav";
import PostRow from "@/components/PostRow";
import SearchToggle from "@/components/SearchToggle";
import HomeBanner from "@/components/HomeBanner";
import { bannerFirst } from "@/lib/banner";
import { boardOf } from "@/lib/boards";
import { configured, listNotices, listPosts, type PostRow as Row } from "@/lib/db";
import { cleanNick, cleanQuery, NOTICE_TARGETS } from "@/lib/post";
import { isAdmin, writeEnabled } from "@/lib/session";
import { currentUser } from "@/lib/auth";
import { myBan } from "@/lib/ban";

export const dynamic = "force-dynamic";

export default async function Board({ searchParams }: { searchParams: Promise<{ b?: string; tab?: string; page?: string; q?: string; by?: string }> }) {
  const sp = await searchParams;
  const board = boardOf(sp.b, sp.tab);
  const page = Math.min(1000, Math.max(1, Number(sp.page) || 1));
  const byAuthor = sp.by === "author"; // 작성자 검색 (2026-12-01)
  const q = byAuthor ? cleanNick(sp.q) : cleanQuery(sp.q);
  const keep = (more: Record<string, string>) => new URLSearchParams({ ...(board.key !== "all" ? { b: board.key } : {}), ...(q ? { q } : {}), ...(q && byAuthor ? { by: "author" } : {}), ...more });
  let posts: Row[] = [];
  let notices: Row[] = [];
  let failed = false;
  if (configured()) {
    try {
      // 게시판마다 첫 쪽 맨 위에 그 게시판 공지 (2026-12-02 사용자). 전체글 = 게시판을 정하지 않은 공지, 공지 게시판·인기글은 고정 없음
      const pinBoard = board.key === "all" ? null : board.head && (NOTICE_TARGETS as readonly string[]).includes(board.head) ? board.head : undefined;
      const pin = pinBoard !== undefined && page === 1 && !q;
      const me = await currentUser(); // 숨긴 글: 쓴 사람·운영자는 제목이 보임 (2026-12-02)
      [posts, notices] = await Promise.all([listPosts({ page, head: board.head, best: board.best, q, by: byAuthor ? "author" : undefined, viewer: { id: me?.id, admin: isAdmin(me?.nickname) } }), pin ? listNotices(pinBoard ?? null) : Promise.resolve([])]);
    } catch {
      failed = true;
    }
  } else failed = true;

  return (
    <div className="wrap layout board">
      <BoardNav current={board.key} />
      <main className="main">
        {board.key === "all" && page === 1 && !q && <HomeBanner first={await bannerFirst()} canPost={writeEnabled() && !(await myBan())} />}
        <div className="boardHead">
          <BoardMenuButton />
          <h1>{board.label}</h1>
          <span className="grow" />
          <SearchToggle target="bsearch" initiallyOpen={!!q} />
          {writeEnabled() && !(await myBan()) && <Link href={board.head && board.head !== "공지" ? `/write?head=${encodeURIComponent(board.head)}` : "/write"} className="btn">글쓰기</Link>}
        </div>
        <form id="bsearch" className={`search${q ? " open" : ""}`} role="search" action="/" method="get">
          {board.key !== "all" && <input type="hidden" name="b" value={board.key} />}
          <select className="input search-by" name="by" defaultValue={byAuthor ? "author" : ""} aria-label="검색 대상">
            <option value="">제목·내용</option>
            <option value="author">작성자</option>
          </select>
          <input className="input" type="search" name="q" defaultValue={q} maxLength={30} placeholder="검색어" aria-label="검색어" />
          <button type="submit" className="btn ghost">검색</button>
          {q && <Link href={board.key !== "all" ? `/?b=${board.key}` : "/"} className="btn ghost">검색 지움</Link>}
        </form>
        {failed && <div className="empty">글을 불러오지 못함<div><a href={`/?${keep({})}`} className="btn ghost retry">다시 불러오기</a></div></div>}
        {!failed && posts.length === 0 && <p className="empty">{q ? `${byAuthor ? "작성자 " : ""}"${q}" 결과 없음` : "글 없음"}</p>}
        {notices.map((p) => <PostRow key={`n${p.id}`} p={p} pinned />)}
        {posts.filter((p) => !notices.some((n) => n.id === p.id)).map((p) => <PostRow key={p.id} p={p} showBoard={!board.head || board.head === "공지" || !!q} />)}
        {(page > 1 || posts.length >= 30) && <nav className="pager" aria-label="쪽">
          {page > 1 && <Link href={`/?${keep({ page: String(page - 1) })}`}>이전</Link>}
          <span className="on" aria-current="page">{page}</span>
          {posts.length >= 30 && <Link href={`/?${keep({ page: String(page + 1) })}`}>다음</Link>}
        </nav>}
      </main>
    </div>
  );
}

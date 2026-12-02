// 내 게시물 (2026-12-01 사용자): 왼쪽 목록 맨 아래 "내 게시물 → 글·댓글". 회원만. 지우는 것은 각 글 화면에서 하나씩(한꺼번에 지우기 없음).
import Link from "next/link";
import { redirect } from "next/navigation";
import BoardNav, { BoardMenuButton } from "@/components/BoardNav";
import PostRow from "@/components/PostRow";
import SearchToggle from "@/components/SearchToggle";
import { currentUser } from "@/lib/auth";
import { cleanQuery } from "@/lib/post";
import { PAGE_SIZE, listMyComments, listMyPosts, type MyCommentRow, type PostRow as Row } from "@/lib/db";
import { shortTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 게시물 · VIBEL", robots: { index: false } };

export default async function Mine({ searchParams }: { searchParams: Promise<{ t?: string; page?: string; q?: string }> }) {
  const sp = await searchParams;
  const comments = sp.t === "comments";
  const page = Math.min(1000, Math.max(1, Number(sp.page) || 1));
  const q = cleanQuery(sp.q); // 내 글: 제목·내용 / 내 댓글: 본문 (2026-12-01 사용자)
  const me = await currentUser();
  if (!me?.nickname) redirect(`/login?next=${encodeURIComponent(comments ? "/mine?t=comments" : "/mine")}`);
  let posts: Row[] = [], mine: MyCommentRow[] = [], failed = false;
  try {
    if (comments) mine = await listMyComments(me.id, page, q); else posts = await listMyPosts(me.id, page, q);
  } catch { failed = true; }
  const n = comments ? mine.length : posts.length;
  const qs = q ? `q=${encodeURIComponent(q)}&` : "";
  const base = comments ? `/mine?t=comments&${qs}` : `/mine?${qs}`;
  const clear = comments ? "/mine?t=comments" : "/mine";
  return (
    <div className="wrap layout board">
      <BoardNav current={comments ? "mine-comments" : "mine-posts"} />
      <main className="main">
        <div className="boardHead">
          <BoardMenuButton />
          <h1>{comments ? "내 댓글" : "내 글"}</h1>
          <span className="grow" />
          <SearchToggle target="msearch" initiallyOpen={!!q} />
        </div>
        <form id="msearch" className={`search${q ? " open" : ""}`} role="search" action="/mine" method="get">
          {comments && <input type="hidden" name="t" value="comments" />}
          <input className="input" type="search" name="q" defaultValue={q} maxLength={30} placeholder={comments ? "댓글 내용" : "제목·내용"} aria-label={comments ? "내 댓글 검색어" : "내 글 검색어"} />
          <button type="submit" className="btn ghost">검색</button>
          {q && <Link href={clear} className="btn ghost">검색 지움</Link>}
        </form>
        {failed && <div className="empty">불러오지 못함<div><a href={`${base}page=${page}`} className="btn ghost retry">다시 불러오기</a></div></div>}
        {!failed && n === 0 && <p className="empty">{page > 1 ? "더 없음" : q ? `"${q}" 결과 없음` : comments ? "단 댓글 없음" : "쓴 글 없음"}</p>}
        {posts.map((p) => <PostRow key={p.id} p={p} mine showBoard />)}
        {mine.map((c) => (
          <Link key={c.id} href={`/p/${c.post_id}#comments`} className="row my-c">
            <span className="my-c-body">{c.body}</span>
            <span className="meta">
              <span className="my-c-post">{c.post?.title ?? "숨겨진 글"}</span>
              <span>{shortTime(c.created_at)}</span>
            </span>
          </Link>
        ))}
        {(page > 1 || n >= PAGE_SIZE) && <nav className="pager" aria-label="쪽">
          {page > 1 && <Link href={`${base}page=${page - 1}`}>이전</Link>}
          <span className="on" aria-current="page">{page}</span>
          {n >= PAGE_SIZE && <Link href={`${base}page=${page + 1}`}>다음</Link>}
        </nav>}
      </main>
    </div>
  );
}

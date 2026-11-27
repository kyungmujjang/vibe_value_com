import Link from "next/link";
import { loginEnabled } from "@/lib/session";
import PostRow from "@/components/PostRow";
import ScoreBox from "@/components/ScoreBox";
import { configured, listPosts, type PostRow as Row } from "@/lib/db";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "all", label: "전체" },
  { key: "best", label: "개념글" },
  { key: "score", label: "점수판" },
  { key: "question", label: "질문" },
];

export default async function Board({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "all";
  const page = Math.min(1000, Math.max(1, Number(sp.page) || 1));
  let posts: Row[] = [];
  let failed = false;
  if (configured()) {
    try {
      posts = await listPosts({ page, tab });
    } catch {
      failed = true;
    }
  } else failed = true;

  return (
    <div className="wrap layout">
      <main className="main">
        <div className="boardHead">
          <h1>메인</h1>
          <nav className="tabs" aria-label="보기">
            {TABS.map((t) => (
              <Link key={t.key} href={t.key === "all" ? "/" : `/?tab=${t.key}`} className={t.key === tab ? "on" : ""}>{t.label}</Link>
            ))}
          </nav>
          <span style={{ flex: 1 }} />
          {loginEnabled() && <Link href="/write" className="btn">글쓰기</Link>}
        </div>
        {failed && <p className="empty">글을 불러오지 못함</p>}
        {!failed && posts.length === 0 && <p className="empty">글 없음</p>}
        {posts.map((p) => <PostRow key={p.id} p={p} />)}
        <nav className="pager" aria-label="쪽">
          {page > 1 && <Link href={`/?${new URLSearchParams({ ...(tab !== "all" ? { tab } : {}), page: String(page - 1) })}`}>이전</Link>}
          <Link href="#" className="on" aria-current="page">{page}</Link>
          {posts.length > 0 && <Link href={`/?${new URLSearchParams({ ...(tab !== "all" ? { tab } : {}), page: String(page + 1) })}`}>다음</Link>}
        </nav>
      </main>
      <aside className="side">
        <ScoreBox />
      </aside>
    </div>
  );
}

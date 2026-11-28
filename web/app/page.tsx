import Link from "next/link";
import { loginEnabled } from "@/lib/session";
import PostRow from "@/components/PostRow";
import ScoreBox from "@/components/ScoreBox";
import { configured, listPosts, type PostRow as Row } from "@/lib/db";
import { cleanQuery } from "@/lib/post";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "all", label: "전체" },
  { key: "best", label: "인기글" },
  { key: "score", label: "점수판" },
  { key: "question", label: "질문" },
];

export default async function Board({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "all";
  const page = Math.min(1000, Math.max(1, Number(sp.page) || 1));
  const q = cleanQuery(sp.q);
  const keep = (more: Record<string, string>) => new URLSearchParams({ ...(tab !== "all" ? { tab } : {}), ...(q ? { q } : {}), ...more });
  let posts: Row[] = [];
  let failed = false;
  if (configured()) {
    try {
      posts = await listPosts({ page, tab, q });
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
        <form className="search" role="search" action="/" method="get">
          {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
          <input className="input" type="search" name="q" defaultValue={q} maxLength={30} placeholder="제목·내용 검색" aria-label="검색어" />
          <button type="submit" className="btn ghost">검색</button>
          {q && <Link href={tab !== "all" ? `/?tab=${tab}` : "/"} className="small">검색 지움</Link>}
        </form>
        {failed && <p className="empty">글을 불러오지 못함</p>}
        {!failed && posts.length === 0 && <p className="empty">{q ? `"${q}" 결과 없음` : "글 없음"}</p>}
        {posts.map((p) => <PostRow key={p.id} p={p} />)}
        <nav className="pager" aria-label="쪽">
          {page > 1 && <Link href={`/?${keep({ page: String(page - 1) })}`}>이전</Link>}
          <Link href="#" className="on" aria-current="page">{page}</Link>
          {posts.length >= 30 && <Link href={`/?${keep({ page: String(page + 1) })}`}>다음</Link>}
        </nav>
      </main>
      <aside className="side">
        <ScoreBox />
      </aside>
    </div>
  );
}

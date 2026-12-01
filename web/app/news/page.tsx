// AI 뉴스 (2026-12-01 사용자 결정): AI타임스·긱뉴스 RSS의 제목·언론사·시간만, 누르면 원래 기사로(새 창).
// 커뮤니티 글과 구분: 왼쪽 목록에서 "바깥 소식" 묶음 + 신문 아이콘, 줄마다 언론사 이름 + 바깥으로 나가는 화살표, 닉네임·조회·추천 없음.
import Link from "next/link";
import BoardNav, { BoardMenuButton } from "@/components/BoardNav";
import { getNews } from "@/lib/news";
import { NEWS_SOURCES, type NewsItem } from "@/lib/newsParse";
import { shortTime } from "@/lib/time";

export const revalidate = 1800;
export const metadata = { title: "AI 뉴스 · VIBEL" };

const KEYS = Object.keys(NEWS_SOURCES) as NewsItem["source"][];

export default async function News({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const sp = await searchParams;
  const pick = KEYS.find((k) => k === sp.s);
  const { items } = await getNews();
  const list = (pick ? items.filter((n) => n.source === pick) : items).slice(0, 60);
  return (
    <div className="wrap layout board">
      <BoardNav current="news" />
      <main className="main">
        <div className="boardHead">
          <BoardMenuButton />
          <h1>AI 뉴스</h1>
          <nav className="tabs" aria-label="언론사">
            <Link href="/news" className={!pick ? "on" : ""}>전체</Link>
            {KEYS.map((k) => <Link key={k} href={`/news?s=${k}`} className={pick === k ? "on" : ""}>{NEWS_SOURCES[k].name}</Link>)}
          </nav>
        </div>
        {list.length === 0 && <p className="empty">소식을 불러오지 못함</p>}
        <ul className="news">
          {list.map((n) => (
            <li key={n.url}>
              <a className="news-row" href={n.url} target="_blank" rel="noopener noreferrer nofollow">
                <span className={`news-src ${n.source}`}>{NEWS_SOURCES[n.source].name}</span>
                <span className="news-t">{n.title}</span>
                <time className="news-at" dateTime={n.at}>{shortTime(n.at)}</time>
                <svg className="news-out" width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </a>
            </li>
          ))}
        </ul>
        <p className="news-credit">
          출처 <a href={NEWS_SOURCES.aitimes.home} target="_blank" rel="noopener noreferrer">AI타임스</a> · <a href={NEWS_SOURCES.geeknews.home} target="_blank" rel="noopener noreferrer">긱뉴스</a> · 제목·링크만, 저작권은 각 사이트
        </p>
      </main>
    </div>
  );
}

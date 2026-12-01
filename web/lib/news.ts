// AI 뉴스 받기 (서버 전용). 두 RSS를 30분마다 한 번만 받음(Next 캐시) — 페이지를 열 때마다 언론사에 요청하지 않음.
// 한쪽이 실패해도 다른 쪽은 보여 줌. 본문·사진은 안 가져옴.
import "server-only";
import { NEWS_SOURCES, parseFeed, type NewsItem } from "./newsParse.ts";

async function one(source: NewsItem["source"]): Promise<NewsItem[]> {
  try {
    const res = await fetch(NEWS_SOURCES[source].feed, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; VIBEL-news)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const text = (await res.text()).slice(0, 1_000_000);
    return parseFeed(text, source);
  } catch { return []; }
}

export async function getNews(): Promise<{ items: NewsItem[]; failed: NewsItem["source"][] }> {
  const [a, g] = await Promise.all([one("aitimes"), one("geeknews")]);
  const failed: NewsItem["source"][] = [];
  if (!a.length) failed.push("aitimes");
  if (!g.length) failed.push("geeknews");
  return { items: [...a, ...g].sort((x, y) => y.at.localeCompare(x.at)), failed };
}

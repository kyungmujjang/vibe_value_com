// AI 뉴스 (2026-12-01 사용자 결정): AI타임스·긱뉴스 RSS에서 **제목·링크·시간만** 꺼냄 (본문·사진은 안 가져옴 — 저작권).
// 순수 함수 (lib/news.ts가 받아 온 글자를 넘김). 링크는 그 언론사 주소일 때만 받음.
export type NewsItem = { source: "aitimes" | "geeknews"; title: string; url: string; at: string };
export const NEWS_SOURCES = {
  aitimes: { name: "AI타임스", home: "https://www.aitimes.com", feed: "https://www.aitimes.com/rss/allArticle.xml", host: /^(www\.)?aitimes\.com$/ },
  geeknews: { name: "긱뉴스", home: "https://news.hada.io", feed: "https://news.hada.io/rss/news", host: /^news\.hada\.io$/ },
} as const;

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function clean(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 31 ? String.fromCodePoint(n) : ""; }
      return ENT[e.toLowerCase()] ?? m;
    })
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function safeUrl(raw: string, host: RegExp): string | null {
  try {
    const u = new URL(clean(raw));
    if (u.protocol !== "https:" || !host.test(u.hostname)) return null;
    for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
    return u.toString();
  } catch { return null; }
}

/** "2026-12-01 13:07:16"(AI타임스, 한국 시간·시간대 없음) 또는 RFC 822 / ISO 8601 → ISO. 못 읽으면 null. */
export function parseDate(raw: string): string | null {
  const s = clean(raw);
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  const d = local ? new Date(`${local[1]}-${local[2]}-${local[3]}T${local[4]}:${local[5]}:${local[6] || "00"}+09:00`) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const tag = (block: string, name: string) => new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(block)?.[1] ?? "";

/** RSS(item)·Atom(entry) 둘 다. 제목 200자, 최대 max개. */
export function parseFeed(xml: string, source: NewsItem["source"], max = 30): NewsItem[] {
  const host = NEWS_SOURCES[source].host;
  const out: NewsItem[] = [];
  for (const m of xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)) {
    const b = m[0];
    const title = clean(tag(b, "title")).slice(0, 200);
    const link = tag(b, "link") || (/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i.exec(b)?.[1] ?? /<link\b[^>]*href=["']([^"']+)["']/i.exec(b)?.[1] ?? "");
    const url = link ? safeUrl(link, host) : null;
    const at = parseDate(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"));
    if (title && url && at) out.push({ source, title, url, at });
    if (out.length >= max) break;
  }
  return out;
}

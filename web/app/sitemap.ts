import type { MetadataRoute } from "next";
import { BOARDS } from "@/lib/boards";
import { listSitemapPosts } from "@/lib/db";

// 사이트맵 (2026-12-07 사용자): 공개 화면 + 게시판 + 공개 글. 한 시간마다 새로.
const SITE = "https://www.vibellonia.com";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${SITE}/score`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE}/apps`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE}/news`, changeFrequency: "hourly", priority: 0.5 },
    ...BOARDS.filter((b) => !b.href && b.key !== "all").map((b) => ({ url: `${SITE}/?b=${b.key}`, changeFrequency: "daily" as const, priority: 0.6 })),
    ...["privacy", "terms", "rules"].map((p) => ({ url: `${SITE}/${p}`, changeFrequency: "monthly" as const, priority: 0.2 })),
  ];
  let posts: MetadataRoute.Sitemap = [];
  try {
    posts = (await listSitemapPosts()).map((p) => ({ url: `${SITE}/p/${p.id}`, lastModified: new Date(p.edited_at ?? p.created_at), changeFrequency: "weekly" as const, priority: 0.7 }));
  } catch { /* DB에 못 닿으면 화면 목록만 */ }
  return [...pages, ...posts];
}

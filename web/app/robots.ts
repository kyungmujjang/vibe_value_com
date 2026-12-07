import type { MetadataRoute } from "next";

// 검색 로봇 안내 (2026-12-07 사용자): 개인·운영·로그인·글쓰기 화면과 API는 들르지 않게.
// 화면마다 둔 robots: { index: false }는 그대로 (robots.txt는 권고라 둘 다 둠).
const SITE = "https://www.vibellonia.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", "/me", "/mine", "/reports", "/forgot", "/reset", "/login", "/signup", "/onboarding", "/write", "/apps/new", "/p/*/edit"],
    },
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}

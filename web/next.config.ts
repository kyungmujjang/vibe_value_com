import type { NextConfig } from "next";

// 이 서비스도 점검 항목을 통과해야 함: 15번(화면 끼워 넣기 방지·nosniff), 14번(HSTS), 16번(소스맵 안 내보냄)
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"], // 성적표 첫 화면 사진 (lib/screenshot.ts)
  // 크롬 압축 파일(bin/*.br)은 실행 중에 파일로 읽어서 자동 추적에 안 잡힘 → 사진 함수에 직접 포함 (2026-12-01 배포본 422 원인)
  outputFileTracingIncludes: { "/api/shot": ["./node_modules/@sparticuz/chromium/bin/**"] },
  productionBrowserSourceMaps: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;

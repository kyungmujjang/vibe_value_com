import type { NextConfig } from "next";

// 이 서비스도 점검 항목을 통과해야 함: 15번(화면 끼워 넣기 방지·nosniff), 14번(HSTS), 16번(소스맵 안 내보냄)
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// sharp(사진 다시 그리기, 48MB)는 사진을 올리는 함수만 씀. 나머지 함수 묶음에서 빼서 배포 하나 크기를 줄임
// (2026-12-01: 함수 49개마다 sharp가 들어가 배포 하나 ≈ 1.5GB → Vercel 무료 Functions Storage 10GB 초과)
const SHARP_ROUTES = ["/api/posts", "/api/apps"]; // Next는 "포함" 비교라 /api/posts/[id]·/api/apps/[id]·verify도 같이 걸림 (2개 더, 약 100MB — 받아들임)
// sharp가 부르는 패키지도 같이 넣어야 함 (2026-12-02: 빠져서 "Cannot find package 'detect-libc'"로 사진 저장이 모두 실패). @img/colour는 @img 안.
const SHARP_FILES = ["./node_modules/sharp/**", "./node_modules/@img/**", "./node_modules/detect-libc/**", "./node_modules/semver/**"];

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"], // 성적표 첫 화면 사진 (lib/screenshot.ts)
  // 크롬 압축 파일(bin/*.br)은 실행 중에 파일로 읽어서 자동 추적에 안 잡힘 → 사진 함수에 직접 포함 (2026-12-01 배포본 422 원인)
  outputFileTracingIncludes: {
    "/api/shot": ["./node_modules/@sparticuz/chromium/bin/**"],
    ...Object.fromEntries(SHARP_ROUTES.map((r) => [r, SHARP_FILES])),
  },
  outputFileTracingExcludes: { "**": SHARP_FILES },
  productionBrowserSourceMaps: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;

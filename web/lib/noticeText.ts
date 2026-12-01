// 사이트 알림 띠 글자 확인 (순수 함수 — 테스트용으로 lib/notice.ts에서 나눔, 2026-12-02)
export const NOTICE_MAX = 120;

/** 알림 글자 확인: 120자, 줄바꿈 없음. 링크는 우리 사이트 안 주소만("/"로 시작, "//" 아님). */
export function checkNotice(text: unknown, link: unknown): { text: string; link: string | null } | null {
  const t = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
  if (t.length > NOTICE_MAX) return null;
  const l = typeof link === "string" ? link.trim() : "";
  if (l && (!l.startsWith("/") || l.startsWith("//") || l.length > 200 || /[\s<>"']/.test(l))) return null;
  return { text: t, link: l || null };
}

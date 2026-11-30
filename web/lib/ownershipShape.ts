// 주인 인증 순수 함수 (테스트 lib/ownership.test.ts). 실제 요청·저장은 lib/ownership.ts.
const META = /<meta\b[^>]*>/gi;

/** 첫 화면 HTML에 <meta name="vibel-verify" content="인증 글자">가 있는가 (다른 meta·본문 글자는 인정 안 함). */
export function hasToken(html: string, token: string): boolean {
  for (const m of html.match(META) ?? []) if (/name\s*=\s*["']?vibel-verify["'\s>]/i.test(m) && m.includes(token)) return true;
  return false;
}

/** 같은 사이트 (www 붙은 것도 같다고 봄). */
export const sameSite = (a: string, b: string) => a.replace(/^www\./, "") === b.replace(/^www\./, "");

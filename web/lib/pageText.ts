// 링크 검토용: HTML에서 제목·보이는 글자만 (순수 함수, lib/linkReview.ts가 씀).
const MAX_TEXT = 3000;

/** HTML → 제목 + 보이는 글자 (스크립트·스타일 빼고, 공백 줄임). */
export function pageText(html: string): string {
  const title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").trim();
  const body = html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
  return `제목: ${title}\n${body}`.slice(0, MAX_TEXT);
}

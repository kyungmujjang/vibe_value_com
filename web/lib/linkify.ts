// 글 본문 링크 (2026-12-02 사용자: 본문의 주소만 누를 수 있게, 댓글은 글자 그대로). 서버 전용 (linkShape가 node:net을 씀).
// https 주소만, 단축 주소·바로 내려받는 파일·IP 주소·아이디 붙은 주소(https://a.com@b.com 꼴)는 링크로 안 바꾸고 글자 그대로.
import { isIP } from "node:net";
import { shapeProblem } from "./linkShape.ts";

export type LinkPiece = { text: string } | { href: string; text: string };
const URL_RE = /https:\/\/[^\s<>"'`\[\]{}|\\^]+/gi;
const TRAIL = /[.,;:!?。、，…'"’”)\]}>»」』】]+$/;

/** 쓸 수 있는 링크면 정리한 주소, 아니면 null. */
export function safeHref(raw: string): string | null {
  if (raw.length > 500) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host.includes(".") || isIP(host)) return null;
  if (shapeProblem(u)) return null;
  return u.toString();
}

/** 글자 → 글자·링크 조각. 끝에 붙은 문장 부호는 링크에서 뺌(괄호는 짝이 맞으면 남김). */
export function linkify(text: string): LinkPiece[] {
  const out: LinkPiece[] = [];
  let at = 0;
  for (const m of text.matchAll(URL_RE)) {
    let url = m[0];
    for (;;) {
      const t = url.match(TRAIL)?.[0];
      if (!t) break;
      // 닫는 괄호가 주소 안 여는 괄호와 짝이면 주소의 일부 (위키 주소 등)
      if (t.endsWith(")") && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) break;
      url = url.slice(0, -1);
    }
    const href = safeHref(url);
    if (!href) continue; // 그대로 글자 (아래에서 한꺼번에)
    if (m.index! > at) out.push({ text: text.slice(at, m.index) });
    out.push({ href, text: url });
    at = m.index! + url.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** 본문의 누를 수 있는 링크 주소들. */
export function linksIn(body: string): string[] {
  return linkify(body).flatMap((p) => ("href" in p ? [p.href] : []));
}

/** 댓글이 달린 글에서 고칠 때 새로 생긴 링크 (2026-12-02 사용자: 댓글을 모은 뒤 링크로 바꿔치기 막기). */
export function newLinks(before: string, after: string): string[] {
  const had = new Set(linksIn(before));
  return linksIn(after).filter((h) => !had.has(h));
}

/** 본문에 누를 수 있는 링크가 있나 (신고 사유 "악성 링크"를 보일지). */
export function hasLink(body: string): boolean {
  return linkify(body).some((p) => "href" in p);
}

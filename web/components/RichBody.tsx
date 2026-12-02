// 글 화면 본문 (2026-12-02): lib/richText.ts 표시 글자 → React 요소만 (HTML 그대로 넣지 않음). 사진은 posts.images 자리.
// https 주소는 누를 수 있는 링크 (lib/linkify.ts — 새 창, nofollow·noopener·noreferrer). 코드 블록 안은 글자 그대로.
// 글자 크기 8~40pt·아무 글자색·형광펜 (2026-12-02 사용자). 흰 바탕에서 안 보이는 아주 밝은 글자색은 형광펜 안에서만 씀(글 숨기기 막기).
import type { ReactNode } from "react";
import { kindOf, luminance, parse, valueOf, type RNode } from "@/lib/richText";
import { linkify } from "@/lib/linkify";

const TOO_LIGHT = 0.8; // 흰 바탕 대비 약 1.3:1 — 사실상 안 보임

export default function RichBody({ body, image }: { body: string; image: (i: number) => ReactNode }) {
  const draw = (ns: RNode[], key: string, inMark: boolean): ReactNode[] => ns.map((n, i) => {
    const k = `${key}.${i}`;
    if (n.t === "text") return linkify(n.v).map((p, j) => ("href" in p
      ? <a key={`${k}.${j}`} href={p.href} target="_blank" rel="nofollow ugc noopener noreferrer" className="post-link">{p.text}</a>
      : <span key={`${k}.${j}`}>{p.text}</span>));
    if (n.t === "code") return <pre key={k} className="post-code"><code>{n.v}</code></pre>;
    if (n.t === "img") return <span key={k}>{image(n.n - 1)}</span>;
    const kind = kindOf(n.m);
    const kids = draw(n.kids, k, inMark || kind === "h");
    if (kind === "b") return <b key={k}>{kids}</b>;
    if (kind === "i") return <i key={k}>{kids}</i>;
    if (kind === "u") return <u key={k}>{kids}</u>;
    if (kind === "big") return <span key={k} className="rt-big">{kids}</span>;
    if (kind === "s") return <span key={k} style={{ fontSize: `${valueOf(n.m)}pt`, lineHeight: 1.4 }}>{kids}</span>;
    if (kind === "h") return <mark key={k} className="rt-hl" style={{ backgroundColor: valueOf(n.m) }}>{kids}</mark>;
    const c = valueOf(n.m);
    if (!inMark && luminance(c) > TOO_LIGHT) return <span key={k}>{kids}</span>;
    return <span key={k} style={{ color: c }}>{kids}</span>;
  });
  return <>{draw(parse(body), "r", false)}</>;
}

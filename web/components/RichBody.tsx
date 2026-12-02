// 글 화면 본문 (2026-12-02): lib/richText.ts 표시 글자 → React 요소만 (HTML 그대로 넣지 않음). 사진은 posts.images 자리.
// https 주소는 누를 수 있는 링크 (lib/linkify.ts — 새 창, nofollow·noopener·noreferrer). 코드 블록 안은 글자 그대로.
import type { ReactNode } from "react";
import { COLORS, parse, type ColorKey, type RNode } from "@/lib/richText";
import { linkify } from "@/lib/linkify";

export default function RichBody({ body, image }: { body: string; image: (i: number) => ReactNode }) {
  const draw = (ns: RNode[], key: string): ReactNode[] => ns.map((n, i) => {
    const k = `${key}.${i}`;
    if (n.t === "text") return linkify(n.v).map((p, j) => ("href" in p
      ? <a key={`${k}.${j}`} href={p.href} target="_blank" rel="nofollow ugc noopener noreferrer" className="post-link">{p.text}</a>
      : <span key={`${k}.${j}`}>{p.text}</span>));
    if (n.t === "code") return <pre key={k} className="post-code"><code>{n.v}</code></pre>;
    if (n.t === "img") return <span key={k}>{image(n.n - 1)}</span>;
    const kids = draw(n.kids, k);
    if (n.m === "b") return <b key={k}>{kids}</b>;
    if (n.m === "i") return <i key={k}>{kids}</i>;
    if (n.m === "u") return <u key={k}>{kids}</u>;
    if (n.m === "big") return <span key={k} className="rt-big">{kids}</span>;
    return <span key={k} style={{ color: COLORS[n.m.slice(2) as ColorKey] }}>{kids}</span>;
  });
  return <>{draw(parse(body), "r")}</>;
}

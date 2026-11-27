import Link from "next/link";
import type { PostRow as Row } from "@/lib/db";
import { shortTime } from "@/lib/time";

export default function PostRow({ p }: { p: Row }) {
  return (
    <Link href={`/p/${p.id}`} className="row">
      <span className="t">
        <span className="head">[{p.head}]</span>
        <span className="title">{p.title}</span>
        {p.comment_count > 0 && <span className="cc">[{p.comment_count}]</span>}
        {p.card && typeof p.card.score === "number" && <span className="badge" aria-label={`점수 ${p.card.score}`}>{p.card.score}</span>}
      </span>
      <span className="meta">
        <span className="member">{p.author?.nickname ?? "탈퇴"}</span>
        <span>{shortTime(p.created_at)}</span>
        <span>조회 {p.views}</span>
        <span>추천 {p.up}</span>
      </span>
    </Link>
  );
}

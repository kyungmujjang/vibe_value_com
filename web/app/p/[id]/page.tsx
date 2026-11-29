import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import CommentActions from "@/components/CommentActions";
import CommentForm from "@/components/CommentForm";
import ReportButton from "@/components/ReportButton";
import VoteBox from "@/components/VoteBox";
import { getMyVote, getPost, listComments } from "@/lib/db";
import { voterKeyFromHeaders } from "@/lib/visitor";
import { shortTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  let post, comments;
  try {
    [post, comments] = await Promise.all([getPost(id), listComments(id)]);
  } catch {
    return <div className="wrap layout"><p className="empty">글을 불러오지 못함</p></div>;
  }
  if (!post) notFound();
  const h = await headers();
  const key = voterKeyFromHeaders((n) => h.get(n));
  const mine = key ? await getMyVote(post.id, key) : 0;
  const card = post.card;

  return (
    <div className="wrap layout">
      <main className="main post">
        <Link href="/" className="small">← 메인</Link>
        <h1 style={{ marginTop: 10 }}><span className={`head h-${post.head}`} style={{ fontSize: 13, verticalAlign: "middle", marginRight: 6 }}>{post.head}</span>{post.title}</h1>
        <div className="meta">
          <span className="member" style={{ color: "var(--ink)" }}>{post.author?.nickname ?? "탈퇴"}</span>
          {card?.verified && <span className="verified">주인 인증</span>}
          <span>{shortTime(post.created_at)}</span>
          <span>조회 {post.views}</span>
          <span>추천 {post.up}</span>
          <span>댓글 {post.comment_count}</span>
          <ReportButton target="post" targetId={post.id} />
        </div>
        <article>{post.body}</article>
        <VoteBox postId={post.id} up={post.up} down={post.down} mine={mine} />

        {card && (
          <section className="box dark" aria-label="점수 카드">
            <h2>점수</h2>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              {typeof card.prev_score === "number" && <span style={{ fontFamily: "Orbitron", color: "#9A9AC4", textDecoration: "line-through" }}>{card.prev_score}</span>}
              <span style={{ fontFamily: "Orbitron", fontWeight: 900, fontSize: 52, color: "var(--yellow)" }}>{card.score ?? "보류"}</span>
              <span style={{ fontFamily: "'Black Han Sans'", color: "var(--yellow)" }}>점</span>
            </div>
            <span className="small">{card.scope}</span>
            {Object.keys(card.by_group).length > 0 && (
              <span className="small">남은 것: {Object.entries(card.by_group).map(([g, n]) => `${g} ${n}`).join(" · ")}</span>
            )}
            <Link href="/score" className="btn yellow">내 것도 점수 내기</Link>
          </section>
        )}

        <section className="comments" aria-label="댓글">
          <div style={{ padding: "10px 2px", fontWeight: 700, fontSize: 14 }}>댓글 {comments.length}</div>
          {comments.map((c) => (
            <div key={c.id} className="comment">
              <span className="small">
                {c.author_id ? <b style={{ color: "var(--ink)" }}>{c.author?.nickname ?? "탈퇴"}</b> : <span>{c.anon_nick}<span className="tag">{c.anon_no}</span></span>}
                {"  "}{shortTime(c.created_at)}
                {!c.author_id && <CommentActions id={c.id} body={c.body} />}
                <ReportButton target="comment" targetId={c.id} />
              </span>
              <span className="body">{c.body}</span>
            </div>
          ))}
          <CommentForm postId={post.id} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} />
        </section>
      </main>
    </div>
  );
}

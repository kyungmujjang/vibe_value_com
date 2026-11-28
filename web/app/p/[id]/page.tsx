import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import CommentActions from "@/components/CommentActions";
import CommentForm from "@/components/CommentForm";
import PostScore from "@/components/PostScore";
import ReportButton from "@/components/ReportButton";
import VoteBox from "@/components/VoteBox";
import { getMyVote, getPost, listComments } from "@/lib/db";
import { voterKeyFromHeaders } from "@/lib/visitor";
import { shortTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function PostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { id: raw } = await params;
  const sv = (await searchParams).v;
  const v = sv === "b" || sv === "c" ? sv : "a"; // 시안 고르는 동안만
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
    <div className="wrap post-wrap">
      <main className="post">
        <Link href="/" className="back">← 게시판</Link>
        <div className="post-head">
          <span className={`head h-${post.head}`}>{post.head}</span>
          <h1>{post.title}</h1>
        </div>
        <div className="meta">
          <span className="member">{post.author?.nickname ?? "탈퇴"}</span>
          {card?.verified && <span className="verified">주인 인증</span>}
          <span>{shortTime(post.created_at)}</span>
          <span>조회 {post.views}</span>
          <span>추천 {post.up}</span>
          <span className="grow" />
          <ReportButton target="post" targetId={post.id} />
        </div>
        {card && v === "c" && <PostScore card={card} v="c" />}
        {card && v === "a" && <PostScore card={card} v="a" />}
        <article>{post.body}</article>
        {card && v === "b" && <PostScore card={card} v="b" />}
        <VoteBox postId={post.id} up={post.up} down={post.down} mine={mine} />

        <section className="comments" aria-label="댓글">
          <h2 className="c-title">댓글 <b>{comments.length}</b></h2>
          {comments.map((c) => (
            <div key={c.id} className="comment">
              <div className="c-head">
                {c.author_id
                  ? <b className="c-who">{c.author?.nickname ?? "탈퇴"}</b>
                  : <span className="c-who anon">{c.anon_nick}{c.anon_no}</span>}
                <span className="c-time">{shortTime(c.created_at)}</span>
                <span className="grow" />
                {!c.author_id && <CommentActions id={c.id} body={c.body} />}
                <ReportButton target="comment" targetId={c.id} />
              </div>
              <span className="body">{c.body}</span>
            </div>
          ))}
          <CommentForm postId={post.id} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} />
        </section>
      </main>
    </div>
  );
}

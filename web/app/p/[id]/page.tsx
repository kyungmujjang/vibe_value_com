import Link from "next/link";
import { headLabel } from "@/lib/boards";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import CommentActions from "@/components/CommentActions";
import CommentForm from "@/components/CommentForm";
import { AppIcon } from "@/components/AppCard";
import GradeCard from "@/components/GradeCard";
import { imageUrl } from "@/lib/app";
import ReportButton from "@/components/ReportButton";
import VoteBox from "@/components/VoteBox";
import { getMyVote, getPost, listComments } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { writeEnabled } from "@/lib/session";
import { canOpenEdit } from "@/lib/post";
import PostOwnerActions from "@/components/PostOwnerActions";
import OwnerVerify from "@/components/OwnerVerify";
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
  const me = await currentUser();
  const mineOwn = writeEnabled() && me?.id === post.author_id;
  const canEdit = mineOwn && canOpenEdit(post.created_at);
  const card = post.card;
  const app = post.head === "앱" ? post.app : null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  // 등급 카드: 주인 인증 + 직접 만듦 + 인증한 호스트가 지금 앱 주소와 같을 때만 (주소를 바꾸면 다시 인증)
  const appHost = app?.url ? new URL(app.url).hostname.toLowerCase() : null;
  const showCard = Boolean(card?.verified && app?.maker === "self" && appHost && card.target_host === appHost);

  return (
    <div className="wrap layout">
      <main className="main post">
        {app ? <Link href="/apps" className="small">← 프로젝트</Link> : <Link href="/" className="small">← 메인</Link>}
        {app ? (
          <div className="app-head">
            <AppIcon path={app.icon} name={post.title} size={72} />
            <div className="app-t">
              <h1>{post.title}</h1>
              <span className="app-line">{app.tagline}</span>
              <span className="app-meta"><Link href={`/apps?c=${encodeURIComponent(app.category)}`}>{app.category}</Link>{app.maker === "intro" && <span>소개</span>}</span>
            </div>
            {app.url && !app.link_hidden && <a className="btn app-open" href={app.url} target="_blank" rel="noopener noreferrer nofollow ugc">열기</a>}
          </div>
        ) : (
          <h1 style={{ marginTop: 10 }}><span className={`head h-${post.head}`} style={{ fontSize: 13, verticalAlign: "middle", marginRight: 6 }}>{headLabel(post.head)}</span>{post.title}</h1>
        )}
        <div className="meta">
          <span className="member" style={{ color: "var(--ink)" }}>{app?.maker === "intro" ? "소개 " : ""}{post.author?.nickname ?? "탈퇴"}</span>
          <span>{shortTime(post.created_at)}{post.edited_at ? " · 수정됨" : ""}</span>
          <span>조회 {post.views}</span>
          <span>추천 {post.up}</span>
          <span>댓글 {post.comment_count}</span>
          {mineOwn && <PostOwnerActions id={post.id} canEdit={canEdit} back={post.head === "앱" ? "/apps" : "/"} />}
          <ReportButton target="post" targetId={post.id} />
        </div>
        {app && app.shots.length > 0 && (
          <div className="app-gallery" aria-label="사진">
            {app.shots.map((p, i) => {
              const src = imageUrl(base, p);
              // eslint-disable-next-line @next/next/no-img-element
              return src ? <img key={p} src={src} alt={`${post.title} 사진 ${i + 1}`} loading="lazy" /> : null;
            })}
          </div>
        )}
        <article>{post.body}</article>
        <VoteBox postId={post.id} up={post.up} down={post.down} mine={mine} />

        {showCard && card && <GradeCard card={card} />}
        {mineOwn && app?.maker === "self" && app.url && <OwnerVerify postId={post.id} verified={showCard} />}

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

import Link from "next/link";
import { BOARDS, headLabel } from "@/lib/boards";
import BoardNav, { BoardMenuButton } from "@/components/BoardNav";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import CommentMenu from "@/components/CommentActions";
import CommentForm from "@/components/CommentForm";
import { AppIcon } from "@/components/AppCard";
import { splitBody } from "@/lib/postImages";
import { imageUrl } from "@/lib/app";
import ReportButton from "@/components/ReportButton";
import VoteBox from "@/components/VoteBox";
import { getMyVote, getPost, listComments, ownerVerified } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { isAdmin, writeEnabled } from "@/lib/session";
import HideButton from "@/components/HideButton";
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
  const admin = isAdmin(me?.nickname); // 운영자: 글·댓글 숨김 단추 (2026-12-01)
  const mineOwn = Boolean(me && writeEnabled() && me.id === post.author_id);
  const canEdit = mineOwn && canOpenEdit(post.created_at);
  const card = post.card;
  const app = post.head === "앱" ? post.app : null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  // "주인 인증" 표시: 주인 인증했고 인증한 호스트가 지금 주소와 같을 때만 (주소를 바꾸면 다시 인증). 점검 등급은 글에 안 붙임 (2026-11-30)
  const showCard = Boolean(app && card && ownerVerified(app, card));
  // 글이 속한 게시판 (2026-11-30: 글을 열어도 왼쪽 게시판 목록과 "← 게시판"으로 맥락 유지)
  const board = post.head === "앱" ? BOARDS.find((b) => b.key === "apps")! : BOARDS.find((b) => b.head === post.head) ?? BOARDS[0];
  const backHref = board.href ?? (board.key === "all" ? "/" : `/?b=${board.key}`);

  return (
    <div className="wrap layout board">
      <BoardNav current={board.key} />
      <main className="main post">
        <div className="post-top">
          <BoardMenuButton />
          <Link href={backHref} className="back">← {board.label}</Link>
        </div>
        {app ? (
          <div className="app-head">
            <AppIcon path={app.icon} name={post.title} size={72} category={app.category} />
            <div className="app-t">
              <h1>{post.title}</h1>
              <span className="app-line">{app.tagline}</span>
              <span className="app-meta"><Link href={`/apps?c=${encodeURIComponent(app.category)}`}>{app.category}</Link>{showCard && <span className="app-verified">주인 인증</span>}</span>
            </div>
            {app.url && !app.link_hidden && <a className="btn app-open" href={app.url} target="_blank" rel="noopener noreferrer nofollow ugc">열기</a>}
          </div>
        ) : (
          <h1 className="post-h"><span className={`head h-${post.head}`}>{headLabel(post.head)}</span>{post.title}</h1>
        )}
        <div className="meta">
          {post.author?.nickname
            ? <Link href={`/?by=author&q=${encodeURIComponent(post.author.nickname)}`} className="member">{post.author.nickname}</Link>
            : <span className="member">탈퇴</span>}
          <span>{shortTime(post.created_at)}{post.edited_at ? " · 수정됨" : ""}</span>
          <span>조회 {post.views}</span>
          <a href="#comments">댓글 {comments.length}</a>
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
        {app ? <article>{post.body}</article> : (
          // 글 중간 사진 (2026-12-01): 본문의 "[사진 N]" 자리에 posts.images[N-1]
          <article>
            {splitBody(post.body, post.images?.length ?? 0).map((piece, i) => {
              if ("text" in piece) return <span key={i}>{piece.text}</span>;
              const src = imageUrl(base, post.images![piece.image]);
              // eslint-disable-next-line @next/next/no-img-element
              return src ? <img key={i} className="post-img" src={src} alt={`${post.title} 사진 ${piece.image + 1}`} loading="lazy" /> : null;
            })}
          </article>
        )}
        <VoteBox postId={post.id} up={post.up} mine={mine} />
        <div className="post-acts">
          {mineOwn && <PostOwnerActions id={post.id} canEdit={canEdit} back={backHref} />}
          {admin && <span className="c-acts"><HideButton target="post" id={post.id} hidden={false} after={backHref} /></span>}
          <ReportButton target="post" targetId={post.id} withLink={Boolean(app?.url && !app.link_hidden)} />
        </div>

        {mineOwn && app?.url && !showCard && <OwnerVerify postId={post.id} />}

        <section className="comments" id="comments" aria-label="댓글">
          <h2 className="comments-h">댓글 {comments.length}</h2>
          {comments.map((c) => (
            <div key={c.id} className="comment">
              <div className="c-h">
                {c.author_id || !c.anon_nick ? <b className="c-who">{c.author?.nickname ?? "탈퇴"}</b> : <span className="c-who anon">{c.anon_nick}<span className="tag">{c.anon_no}</span></span>}
                <span className="c-time">{shortTime(c.created_at)}</span>
              </div>
              <span className="body">{c.body}</span>
              <CommentMenu id={c.id} body={c.body} canEdit={!c.author_id && c.anon_nick ? "anon" : me?.nickname && me.id === c.author_id ? "member" : null} admin={admin} />
            </div>
          ))}
          <CommentForm postId={post.id} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} member={me?.nickname ?? null} />
        </section>
      </main>
    </div>
  );
}

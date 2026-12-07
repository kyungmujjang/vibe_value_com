import Link from "next/link";
import { BOARDS } from "@/lib/boards";
import BoardNav, { BoardMenuButton } from "@/components/BoardNav";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import CommentMenu from "@/components/CommentActions";
import CommentForm from "@/components/CommentForm";
import { AppIcon } from "@/components/AppCard";
import RichBody from "@/components/RichBody";
import { starsText } from "@/lib/repo";
import ViewPing from "@/components/ViewPing";
import { hasLink } from "@/lib/linkify";
import GoneName from "@/components/GoneName";
import { thread } from "@/lib/commentThread";
import { imageUrl } from "@/lib/app";
import ReportButton from "@/components/ReportButton";
import VoteBox from "@/components/VoteBox";
import { getMyVote, getPostFor, listCommentsFor, ownerVerified } from "@/lib/db";
import AuthorTag from "@/components/AuthorTag";
import { activeIpBan, myBan } from "@/lib/ban";
import { banUntilLabel } from "@/lib/banText";
import PurgeButton from "@/components/PurgeButton";
import { canSeeHidden } from "@/lib/hiddenMask";
import { currentUser } from "@/lib/auth";
import { isAdmin, writeEnabled } from "@/lib/session";
import HideButton from "@/components/HideButton";
import PostOwnerActions from "@/components/PostOwnerActions";
import OwnerVerify from "@/components/OwnerVerify";
import { voterKeyFor } from "@/lib/visitor";
import { shortTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const me = await currentUser();
  const admin = isAdmin(me?.nickname); // 운영자: 글·댓글 숨김·삭제, 작성자 이용 정지 (2026-12-01·02)
  const viewer = { id: me?.id, admin };
  let post, comments;
  try {
    [post, comments] = await Promise.all([getPostFor(id, viewer), listCommentsFor(id, viewer)]);
  } catch {
    return <div className="wrap layout"><p className="empty">글을 불러오지 못함</p></div>;
  }
  if (!post) notFound();
  const seeHidden = post.hidden && canSeeHidden(post.author_id, viewer);
  if (post.hidden && !seeHidden) {
    // 운영자가 숨긴 글 (2026-12-02): 쓴 사람·운영자가 아니면 내용 없이 한 줄
    return (
      <div className="wrap layout board">
        <BoardNav current="all" />
        <main className="main post">
          <div className="post-top"><BoardMenuButton /><Link href="/" className="back">← 전체글</Link></div>
          <p className="hidden-page">운영자가 숨긴 글입니다</p></main>
      </div>
    );
  }
  const h = await headers();
  const key = voterKeyFor(me?.nickname ? me.id : null, (n) => h.get(n)); // 회원 = 회원 번호, 손님 = IP 해시 (2026-12-02)
  const mine = key ? await getMyVote(post.id, key) : 0;
  // 정지 중이면 댓글 입력칸 숨김 (2026-12-02): 회원은 계정, 손님은 IP 해시. 회원은 맨 위 띠가 이유를 알려 주고, 손님은 입력칸 자리에 한 줄
  const ban = me?.nickname ? await myBan() : key ? await activeIpBan(key.replace(/^ip:/, "")) : null;
  const mineOwn = Boolean(me && writeEnabled() && me.id === post.author_id);
  const canEdit = mineOwn && !post.hidden; // 언제든 수정 (2026-12-02 사용자), 숨긴 글은 못 고침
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
        <ViewPing id={post.id} />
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
              <span className="app-meta"><Link href={`/apps?c=${encodeURIComponent(app.category)}`}>{app.category}</Link>{app.platforms?.length ? <span className="app-plat">{app.platforms.join(" · ")}</span> : null}{showCard ? <span className="app-verified">주인 인증</span> : <span className="app-intro">소개</span>}</span>
            </div>
            {app.url && !app.link_hidden && <a className="btn app-open" href={app.url} target="_blank" rel="noopener noreferrer nofollow ugc">열기</a>}
          </div>
        ) : (
          <h1 className="post-h">{post.head === "공지" && <span className="head h-공지">공지</span>}{post.title}</h1>
        )}
        {post.repo && (
          // GitHub 저장소 상자 (2026-12-07 사용자: 대표 그림 없음). 별·라이선스는 매일 다시 받음
          <div className="repo-box">
            <div className="repo-t">
              <span className="repo-name">{post.repo.full_name}</span>
              {post.repo.description && <span className="repo-desc">{post.repo.description}</span>}
              <span className="repo-meta"><span>★ {starsText(post.repo.stars)}</span>{post.repo.license && <span>{post.repo.license}</span>}</span>
            </div>
            <a className="btn ghost repo-open" href={`https://github.com/${post.repo.full_name}`} target="_blank" rel="noopener noreferrer nofollow ugc">GitHub</a>
          </div>
        )}
        <div className="meta">
          {post.author?.nickname
            ? <AuthorTag nickname={post.author.nickname} userId={admin && post.author_id !== me?.id && !isAdmin(post.author.nickname) ? post.author_id : undefined} />
            : <GoneName nick={post.author_nick} />}
          <span>{shortTime(post.created_at)}{post.edited_at ? ` · 수정 ${shortTime(post.edited_at)}` : ""}</span>
          <span>조회 {post.views + 1}</span>{/* 지금 연 것까지 (실제로 세는 건 ViewPing) */}
          <a href="#comments">댓글 {comments.length}</a>
        </div>
        {post.hidden && <p className="hidden-note">{admin ? "운영자가 숨긴 글 · 쓴 사람과 운영자만 보임" : "운영자가 숨긴 글 · 나와 운영자만 보임"}</p>}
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
            {/* 글 꾸미기 (2026-12-02): 굵게·크게·색·코드 블록 + 사진 자리 */}
            <RichBody body={post.body} image={(i) => {
              const src = i < (post.images?.length ?? 0) ? imageUrl(base, post.images![i]) : null;
              // eslint-disable-next-line @next/next/no-img-element
              return src ? <img className="post-img" src={src} alt={`${post.title} 사진 ${i + 1}`} loading="lazy" /> : null;
            }} />
          </article>
        )}
        <VoteBox postId={post.id} up={post.up} mine={mine} canUndo={!!me?.nickname} />
        <div className="post-acts">
          {mineOwn && <PostOwnerActions id={post.id} canEdit={canEdit} back={backHref} />}
          {admin && <span className="c-acts"><HideButton target="post" id={post.id} hidden={post.hidden} after={post.hidden ? undefined : backHref} /><PurgeButton target="post" id={post.id} after={backHref} label="삭제" /></span>}
          <ReportButton target="post" targetId={post.id} withLink={Boolean(app?.url && !app.link_hidden) || (!app && hasLink(post.body))} />
        </div>

        {mineOwn && app?.url && !showCard && <OwnerVerify postId={post.id} />}

        <section className="comments" id="comments" aria-label="댓글">
          <h2 className="comments-h">댓글 {comments.length}</h2>
          {/* 답글 (2026-12-02): 원래 댓글 바로 아래, 한 단계. 원래 댓글이 지워졌으면 자리만 */}
          {thread(comments).map((t) => "ghost" in t ? (
            <div key={`g${t.ghost}`} className="comment c-hidden"><span className="body">삭제된 댓글입니다</span></div>
          ) : ((c, reply) => (
            c.hidden && !c.body ? (
              // 운영자가 숨긴 댓글 (2026-12-02): 쓴 회원·운영자가 아니면 내용 없이 한 줄
              <div key={c.id} className={`comment c-hidden${reply ? " reply" : ""}`}><span className="body">운영자가 숨긴 댓글입니다</span></div>
            ) : (
            <div key={c.id} className={`comment${reply ? " reply" : ""}`}>
              <div className="c-h">
                {c.author_id
                  ? (c.author?.nickname
                    ? <AuthorTag nickname={c.author.nickname} className="c-who" userId={admin && c.author_id !== me?.id && !isAdmin(c.author.nickname) ? c.author_id : undefined} />
                    : <GoneName nick={c.author_nick} className="c-who" />)
                  : !c.anon_nick ? <GoneName nick={c.author_nick} className="c-who" />
                    : admin ? <AuthorTag nickname={c.anon_nick} tag={c.anon_no} commentId={c.id} className="c-who anon" />
                    : <span className="c-who anon">{c.anon_nick}<span className="tag">{c.anon_no}</span></span>}
                <span className="c-time">{shortTime(c.created_at)}{c.edited_at ? ` · 수정 ${shortTime(c.edited_at)}` : ""}</span>
                {c.hidden && <span className="hidden-tag">숨김</span>}
              </div>
              <span className="body">{c.body}</span>
              <CommentMenu id={c.id} body={c.body} canEdit={c.hidden ? null : !c.author_id && c.anon_nick ? "anon" : me?.nickname && me.id === c.author_id ? "member" : null} admin={admin} hidden={c.hidden}
                reply={!post.hidden && !ban && !c.hidden ? { postId: post.id, siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "", member: me?.nickname ?? null } : null} />
            </div>
            )
          ))(t.c, t.reply))}
          {!post.hidden && ban && !me?.nickname && <p className="hidden-note">이용 정지 · {banUntilLabel(ban.until)}</p>}
          {!post.hidden && !ban && <CommentForm postId={post.id} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} member={me?.nickname ?? null} />}
        </section>
      </main>
    </div>
  );
}

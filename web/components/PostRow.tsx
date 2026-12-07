import GoneName from "./GoneName";
import Link from "next/link";
import type { PostRow as Row } from "@/lib/db";
import { BEST_MIN_UP } from "@/lib/post";
import { shortTime } from "@/lib/time";
import { Banana } from "./VoteIcons";
import { headLabel, noticeBoardLabel } from "@/lib/boards";
import { starsText } from "@/lib/repo";

function Bubble() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 3.5C2 2.7 2.7 2 3.5 2h9c.8 0 1.5.7 1.5 1.5v6c0 .8-.7 1.5-1.5 1.5H7l-3 2.6V11h-.5C2.7 11 2 10.3 2 9.5z" fill="currentColor" />
    </svg>
  );
}

function Eye() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="8" cy="8" r="2" fill="currentColor" />
    </svg>
  );
}

// 말머리 칸은 공지만 (2026-12-02 사용자: 게시판 안에서는 어느 게시판 글인지 뻔함). 여러 게시판이 섞인 목록(전체글·인기글·검색·내 글)은 아랫줄에 게시판 이름(색 점)
export default function PostRow({ p, pinned = false, mine = false, showBoard = false }: { p: Row; pinned?: boolean; mine?: boolean; showBoard?: boolean }) {
  // 운영자가 숨긴 글 (2026-12-02): 볼 수 없는 사람에겐 제목이 비어 옴 → 누를 수 없는 자리 표시
  if (p.hidden && !p.title) {
    return (
      <div className="row row-hidden" aria-disabled="true">
        <span className="row-l"><span className="t"><span className="title">운영자가 숨긴 글입니다</span></span>
          <span className="meta"><span>{shortTime(p.created_at)}</span></span></span>
      </div>
    );
  }
  return (
    <Link href={`/p/${p.id}`} className={`row${pinned ? " pinned" : ""}`}>
      <span className="row-l">
        <span className="t">
          {p.head === "공지" && <span className="head h-공지">공지{p.notice_board && !pinned ? <span className="nb"> · {noticeBoardLabel(p.notice_board)}</span> : null}</span>}
          <span className="title">{p.title}</span>
          {p.hidden && <span className="hidden-tag">숨김</span>}
          {p.comment_count > 0 && <span className="cc" aria-label={`댓글 ${p.comment_count}`}><Bubble />{p.comment_count}</span>}
        </span>
        <span className="meta">
          {showBoard && p.head !== "공지" && <span className={`bname h-${p.head}`}>{headLabel(p.head)}</span>}
          {!mine && (p.author?.nickname ? <span className="member">{p.author.nickname}</span> : <GoneName nick={p.author_nick} />)}
          <span>{shortTime(p.created_at)}</span>
          {p.repo && <span className="repo-mini" aria-label={`GitHub 별 ${p.repo.stars}`}>★ {starsText(p.repo.stars)}{p.repo.license ? ` · ${p.repo.license}` : ""}</span>}{/* 2026-12-07 사용자: 한 줄 그대로 + 별·라이선스 */}
        </span>
      </span>
      <span className="row-r">
        <span className="views" aria-label={`조회 ${p.views}`}><Eye />{p.views}</span>
        <span className="up" aria-label={`추천 ${p.up}`}><Banana size={15} peeled={p.up >= BEST_MIN_UP} />{p.up}</span>
      </span>
    </Link>
  );
}

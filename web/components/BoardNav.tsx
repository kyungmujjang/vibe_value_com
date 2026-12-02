"use client";
// 게시판 목록: 컴퓨터 = 왼쪽에 주르륵 (네이버 카페 PC판처럼), 휴대폰 = ☰ 버튼을 누르면 왼쪽에서 밀려 나오는 서랍.
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { CATEGORIES } from "@/lib/app";
import { BOARD_GROUPS, MINE_GROUP } from "@/lib/boards";
import { useMember } from "./Member";

const OPEN = "vibel:boards"; // ☰ 버튼(게시판 제목 옆) → 서랍 열기

/** 게시판 제목 옆 ☰ (휴대폰에서만 보임). */
export function BoardMenuButton() {
  return (
    <button type="button" className="bnav-btn" aria-label="게시판 목록" aria-controls="bnav-drawer" onClick={() => window.dispatchEvent(new Event(OPEN))}>
      <svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
    </button>
  );
}

type Props = { current: string; sub?: string };

/** 바깥 소식 칸 표시: 신문 모양 (직접 그린 SVG). */
function NewsIcon() {
  return (
    <svg className="bnav-news-ic" width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 4.5h11v11.5H5a2 2 0 0 1-2-2zM14 7.5h3v7a1.5 1.5 0 0 1-3 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M5.5 7.5h6M5.5 10.5h6M5.5 13.5h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** 프로젝트 칸 아래 카테고리 (2026-12-02 사용자: "프로젝트"는 펼치기만, 이동은 카테고리로 — 맨 위 "전체" = 모든 프로젝트). */
function Cats({ sub, onPick }: { sub?: string; onPick?: () => void }) {
  return (
    <div className="bnav-sub">
      <Link href="/apps" onClick={onPick} className={!sub ? "on" : ""} aria-current={!sub ? "page" : undefined}>전체</Link>
      {CATEGORIES.map((c) => (
        <Link key={c} href={`/apps?c=${encodeURIComponent(c)}`} onClick={onPick} className={sub === c ? "on" : ""} aria-current={sub === c ? "page" : undefined}>{c}</Link>
      ))}
    </div>
  );
}

function List({ current, sub, onPick }: Props & { onPick?: () => void }) {
  // 프로젝트 아래 카테고리: "프로젝트"를 누르면 어느 화면에서든 접고 펼치기만 (이동 없음, 2026-12-02 사용자). 프로젝트 화면이면 펼쳐진 채로 시작, 미끄러지듯 열고 닫음
  const onApps = current === "apps";
  const [shut, setShut] = useState(true);
  const catsId = useId(); // 컴퓨터 목록·휴대폰 서랍 두 곳에 그려져서 id가 겹치지 않게
  useEffect(() => { if (onApps) requestAnimationFrame(() => setShut(false)); }, [onApps]); // 들어올 때도 펼쳐지는 움직임
  const member = useMember();
  const groups = member ? [...BOARD_GROUPS, MINE_GROUP] : BOARD_GROUPS;
  return (
    <>
      {groups.map((g, i) => (
        <div key={i} className={`bnav-g${g.outside ? " bnav-out" : ""}`}>
          {g.title && <div className="bnav-t">{g.title}</div>}
          {g.boards.map((b) => {
            const on = b.key === current;
            if (b.key === "apps") return (
              <div key={b.key} className="bnav-i">
                <button type="button" className={`bnav-toggle${onApps ? " open" : ""}`} onClick={() => setShut((v) => !v)}
                  aria-expanded={!shut} aria-controls={catsId}>
                  {b.label}
                  <svg className={`bnav-caret${!shut ? " up" : ""}`} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <div id={catsId} className={`bnav-fold${shut ? "" : " open"}`} inert={shut}>
                  <div><Cats sub={onApps ? sub : "-"} onPick={onPick} /></div>
                </div>
              </div>
            );
            return (
              <div key={b.key} className="bnav-i">
                <Link href={b.href ?? (b.key === "all" ? "/" : `/?b=${b.key}`)} onClick={() => onPick?.()}
                  className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
                  {g.outside && <NewsIcon />}{b.label}
                </Link>
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

export default function BoardNav({ current, sub }: Props) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLElement | null>(null); // 열기 전 초점 (닫으면 돌려놓음)
  useEffect(() => {
    const on = () => { back.current = document.activeElement as HTMLElement | null; setOpen(true); };
    window.addEventListener(OPEN, on);
    return () => window.removeEventListener(OPEN, on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => closeRef.current?.focus()); // 키보드 초점을 서랍 안으로 (2026-11-30)
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; back.current?.focus?.(); };
  }, [open]);
  return (
    <>
      <nav className="bnav" aria-label="게시판"><List current={current} sub={sub} /></nav>
      <div className={`bnav-shade${open ? " open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <nav id="bnav-drawer" className={`bnav-drawer${open ? " open" : ""}`} aria-label="게시판 목록" aria-hidden={!open} inert={!open} role="dialog" aria-modal="true">
        <button type="button" ref={closeRef} className="bnav-close" aria-label="닫기" onClick={() => setOpen(false)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        <List current={current} sub={sub} onPick={() => setOpen(false)} />
      </nav>
    </>
  );
}

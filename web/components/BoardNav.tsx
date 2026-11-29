// 왼쪽 게시판 목록 (네이버 카페 PC판처럼). 휴대폰 폭에서는 위쪽 가로 줄로 바뀜.
import Link from "next/link";
import { BOARD_GROUPS } from "@/lib/boards";

export default function BoardNav({ current }: { current: string }) {
  return (
    <nav className="bnav" aria-label="게시판">
      {BOARD_GROUPS.map((g, i) => (
        <div key={i} className="bnav-g">
          {g.title && <div className="bnav-t">{g.title}</div>}
          {g.boards.map((b) => (
            <Link key={b.key} href={b.href ?? (b.key === "all" ? "/" : `/?b=${b.key}`)}
              className={b.key === current ? "on" : ""} aria-current={b.key === current ? "page" : undefined}>{b.label}</Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

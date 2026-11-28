import Link from "next/link";
import type { ScoreCard } from "@/lib/db";

// 글 속 점수 카드. 분야·개수만 공개 (구체적 구멍은 주인에게만).
// 시안 a = 밝은 카드(본문 위) · b = 진한 카드(본문 아래) · c = 점수 띠(제목 아래)
export default function PostScore({ card, v }: { card: ScoreCard; v: "a" | "b" | "c" }) {
  const groups = Object.entries(card.by_group);
  const prev = typeof card.prev_score === "number" ? card.prev_score : null;
  const chips = groups.length > 0 && (
    <span className="ps-chips">{groups.map(([g, n]) => <span key={g} className="ps-chip">{g} {n}</span>)}</span>
  );
  if (v === "c") {
    return (
      <div className="ps-strip">
        <span className="ps-num">{card.score ?? "보류"}<small>{card.score === null ? "" : "점"}</small></span>
        <span className="ps-strip-mid">
          {prev !== null && card.score !== null && <span className="ps-prev">{prev} → {card.score > prev ? "+" : ""}{card.score - prev}</span>}
          <span className="ps-scope">{card.scope}</span>
          {chips}
        </span>
        <Link href="/score" className="btn yellow ps-go">내 것도</Link>
      </div>
    );
  }
  return (
    <section className={`ps ps-${v}`} aria-label="점수 카드">
      <div className="ps-score">
        {prev !== null && <span className="ps-prev">{prev}</span>}
        {prev !== null && <span className="ps-arrow" aria-hidden="true">→</span>}
        <span className="ps-num">{card.score ?? "보류"}</span>
        {card.score !== null && <span className="ps-unit">점</span>}
      </div>
      <div className="ps-info">
        <span className="ps-scope">{card.scope}</span>
        {chips}
      </div>
      <Link href="/score" className={`btn ${v === "a" ? "" : "yellow"} ps-go`}>내 것도 점수 내기</Link>
    </section>
  );
}

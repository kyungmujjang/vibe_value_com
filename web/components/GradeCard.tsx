// 글에 붙는 평가 등급 카드 (2026-11-29, 옛 0~100 점수 카드를 대체). 주인 인증한 것만 붙음.
// 묶음 이름·등급 글자만 (경보 이름·구멍 내용은 공개하지 않음). 고친 묶음은 "F → A". 색은 검정·회색 + F만 버건디.
import Link from "next/link";
import type { ScoreCard } from "@/lib/db";

export default function GradeCard({ card }: { card: ScoreCard }) {
  const rows = (card.grades || []).filter((g) => g.grade);
  if (!rows.length) return null;
  const prev = card.prev_grades || {};
  return (
    <section className="qr gc" aria-label="평가 등급">
      <div className="gc-h">
        <h2>평가 등급</h2>
        {card.verified && <span className="small">주인 인증</span>}
      </div>
      {rows.map((g, i) => (
        <div key={g.key} className={`qr-row${i === 0 ? " qr-first" : ""}`}>
          <span className={`qr-g${g.grade === "F" ? " qr-f" : ""}`}>{g.grade}</span>
          <span className="qr-n">{g.name}</span>
          {prev[g.key] && prev[g.key] !== g.grade && (
            <span className="qr-m"><span className={prev[g.key] === "F" ? "qr-bad" : ""}>{prev[g.key]}</span> → {g.grade}</span>
          )}
        </div>
      ))}
      <Link href="/score" className="btn ghost gc-go">내 것도 평가</Link>
    </section>
  );
}

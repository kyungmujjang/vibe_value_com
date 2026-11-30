// 글에 붙는 점검 등급 카드 (2026-11-29, 옛 0~100 점수 카드를 대체). 주인 인증한 것만 붙음.
// 묶음 이름·지금 등급 글자만 (경보 이름·구멍 내용은 공개하지 않음, 고친 기록 "F → A"도 안 보임 — 2026-11-30). 색은 검정·회색 + F만 버건디.
import Link from "next/link";
import type { ScoreCard } from "@/lib/db";

export default function GradeCard({ card }: { card: ScoreCard }) {
  const rows = (card.grades || []).filter((g) => g.grade);
  if (!rows.length) return null;
  return (
    <section className="qr gc" aria-label="점검 등급">
      <div className="gc-h">
        <h2>점검 등급</h2>
        {card.verified && <span className="small">주인 인증</span>}
      </div>
      {rows.map((g, i) => (
        <div key={g.key} className={`qr-row${i === 0 ? " qr-first" : ""}`}>
          <span className={`qr-g${g.grade === "F" ? " qr-f" : ""}`}>{g.grade}</span>
          <span className="qr-n">{g.name}</span>
        </div>
      ))}
      <Link href="/score" className="btn ghost gc-go">내 것도 점검</Link>
    </section>
  );
}

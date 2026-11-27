"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// 노래방 점수 (캔버스 KaraokeMobile·Desktop 시안). 숫자 돌리기는 연출일 뿐 — 점수는 점검 결과 그대로.
export type QuickResult = {
  score: { value: number | null; held?: boolean; note?: string };
  scope: string;
  problems: { count: number; by_group: Record<string, number> };
  critical_problem: boolean;
  keys: string[];
  notices: string[];
  items?: { id: number; title: string; status: string }[];
};

const MARK: Record<string, [string, string]> = {
  pass: ["○ 문제 못 찾음", "#3DE0FF"],
  fail: ["✕ 고칠 것", "#FF6B8F"],
  not_applicable: ["해당 없음", "#9A9AC4"],
  not_checked: ["정밀 점검에서", "#9A9AC4"],
  unknown: ["확인 못 함", "#9A9AC4"],
};

function banner(score: number | null, critical: boolean): string {
  if (critical) return "잠깐! 키 노출됨";
  if (score === null) return "점수 보류";
  if (score >= 95) return "축하합니다! 문제 거의 없음";
  if (score >= 80) return "몇 개만 고치면 끝!";
  if (score >= 60) return "조금만 고치면 만점!";
  if (score >= 40) return "고칠 것 꽤 있음";
  return "지금 바로 고칠 것 있음";
}

export default function Karaoke({ result, loading }: { result: QuickResult | null; loading: boolean }) {
  const [n, setN] = useState(0);
  const [line, setLine] = useState(-1);
  const [done, setDone] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
    clear();
    const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let seed = 7;
    const spin = () => { seed = (seed * 73 + 19) % 97; setN(10 + (seed % 90)); };

    if (loading) {
      setDone(false); setLine(-1);
      const tick = () => { spin(); later(tick, 60); };
      if (!reduce) tick();
      return clear;
    }
    if (!result) return clear;
    const target = result.score.value ?? 0;
    const items = result.items ?? [];
    if (reduce) { setN(target); setLine(items.length); setDone(true); return clear; }
    // 가사(점검 항목)를 한 줄씩 채운 뒤, 숫자가 느려지며 딱 멈춤
    setDone(false);
    items.forEach((_, i) => later(() => setLine(i), i * 170));
    const start = items.length * 170 + 150;
    let elapsed = 0;
    const total = 1100;
    const roll = () => {
      const t = Math.min(1, elapsed / total);
      if (t >= 1) { setN(target); setLine(items.length); later(() => setDone(true), 200); return; }
      spin();
      const step = 40 + 160 * t * t;
      elapsed += step;
      later(roll, step);
    };
    later(roll, start);
    return clear;
  }, [result, loading]);

  const critical = !!result?.critical_problem;
  const score = result?.score.value ?? null;
  const party = done && !critical && score !== null && score >= 60;

  return (
    <section className="karaoke" aria-live="polite">
      {party && <div className="confetti" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <span key={i} className={`c${i % 4}`} style={{ left: `${(i * 37 + 11) % 96}%`, animationDelay: `${(i * 53) % 420}ms` }} />)}</div>}
      <span className={`k-label${loading ? " blink" : ""}`}>{loading ? "점수 확인 중" : "점수"}</span>
      <div className="k-score">
        <span className={`k-digits${done ? " thud" : ""}`}>{result?.score.held && done ? "보류" : loading || result ? n : 0}</span>
        <span className="k-unit">점</span>
      </div>
      {result && (
        <>
          <ol className="k-lyrics">
            {(result.items ?? []).map((it, i) => {
              const [mark, color] = MARK[it.status] ?? MARK.unknown;
              return (
                <li key={it.id} className={i <= line ? "on" : ""}>
                  <span>{it.title}</span>
                  {i <= line && <b style={{ color }}>{mark}</b>}
                </li>
              );
            })}
          </ol>
          <p className={`k-banner${done ? " on" : ""}${critical || (score !== null && score < 60) ? " bad" : ""}`}>{banner(score, critical)}</p>
          {done && (
            <div className="k-after">
              <p className="k-scope">{result.scope} · 같은 코드면 같은 점수</p>
              {result.keys.length > 0 && (
                <div className="k-keys" role="alert">
                  <b>지금 바로 키 재발급</b>
                  {result.keys.map((k) => <span key={k}>{k}</span>)}
                </div>
              )}
              {result.problems.count > 0 && (
                <p className="k-groups">고칠 것 {result.problems.count}개 · {Object.entries(result.problems.by_group).map(([g, c]) => `${g} ${c}`).join(" · ")}</p>
              )}
              <div className="k-btns">
                <Link href="/login?next=/write" className="btn yellow">점수 글 올리기</Link>
                <Link href="/" className="btn ghost">게시판</Link>
              </div>
              <p className="k-note">문제 못 찾음 ≠ 안전 보증</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

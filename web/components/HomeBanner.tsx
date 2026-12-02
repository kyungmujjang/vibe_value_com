"use client";
// 첫 화면 배너 (2026-12-02 사용자): 시안 A(홀로그램)·B(흰 카드 + 작은 성적표) 두 장을 옆으로 넘김.
// 손가락으로 밀기(scroll-snap)·점 단추, 7초마다 다음 장(누르거나 손대는 동안·탭이 숨으면 멈춤, 움직임 줄이기면 자동 넘김 없음).
// 닫기 = 쿠키 vb_hb=off 30일 (서버가 읽어 아예 안 그림 — 깜빡임 없음). 모서리는 직사각형.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const N = 2;
const EVERY = 7000;

function Mark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true">
      <path d="M0 0h10L0 10z" fill="#B0244A" /><path d="M10 0v10H0z" fill="#FFC72C" />
    </svg>
  );
}

// B 오른쪽 작은 성적표 그림 (직접 그린 SVG)
function MiniCard() {
  return (
    <svg className="hb-card" viewBox="0 0 120 150" aria-hidden="true">
      <defs>
        <linearGradient id="hbbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4A1226" /><stop offset="1" stopColor="#24080F" /></linearGradient>
        <linearGradient id="hbs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF7AA2" /><stop offset=".35" stopColor="#FFE27A" /><stop offset=".7" stopColor="#7AE7FF" /><stop offset="1" stopColor="#C59BFF" /></linearGradient>
      </defs>
      <rect x="2" y="2" width="116" height="146" rx="12" fill="url(#hbbg)" stroke="#FFC72C" strokeWidth="3" />
      <path d="M0 60L60 0h16L0 76z" fill="#fff" opacity=".07" />
      <path d="M12 14h8L12 22z" fill="#B0244A" /><path d="M20 14v8h-8z" fill="#FFC72C" />
      <rect x="26" y="15" width="34" height="6" rx="3" fill="#fff" opacity=".85" />
      {([["S", "url(#hbs)", 34], ["A", "#FFC72C", 72], ["B", "#C9D1DC", 110]] as const).map(([g, c, y]) => (
        <g key={g}>
          <rect x="12" y={y - 4} width="96" height="30" rx="7" fill="rgba(255,255,255,.06)" stroke={c} strokeWidth="1.5" />
          <text x="24" y={y + 18} fontSize="18" fontWeight="900" fill={c} fontFamily="Orbitron, sans-serif">{g}</text>
          <rect x="46" y={y + 7} width="50" height="5" rx="2.5" fill="#fff" opacity=".7" />
          <rect x="46" y={y + 15} width="32" height="4" rx="2" fill="#fff" opacity=".35" />
        </g>
      ))}
    </svg>
  );
}

export default function HomeBanner() {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [off, setOff] = useState(false);
  const atRef = useRef(0);
  const hold = useRef(false);
  const still = useRef(false);

  const go = (n: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: still.current ? "auto" : "smooth" });
  };

  useEffect(() => {
    still.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still.current) return;
    const t = setInterval(() => {
      if (hold.current || document.hidden) return;
      go((atRef.current + 1) % N);
    }, EVERY);
    return () => clearInterval(t);
  }, []);

  if (off) return null;
  const close = () => {
    document.cookie = `vb_hb=off; max-age=${60 * 60 * 24 * 30}; path=/; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    setOff(true);
  };
  const x = (light: boolean) => (
    <button type="button" className={`hb-x${light ? " light" : ""}`} aria-label="배너 닫기" onClick={close}>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
    </button>
  );

  return (
    <section className="hb" aria-roledescription="carousel" aria-label="VIBEL 소개"
      onPointerEnter={() => { hold.current = true; }} onPointerLeave={() => { hold.current = false; }}
      onFocus={() => { hold.current = true; }} onBlur={() => { hold.current = false; }}
      onTouchStart={() => { hold.current = true; }} onTouchEnd={() => { hold.current = false; }}>
      <div className="hb-track" ref={track} onScroll={(e) => {
        const el = e.currentTarget;
        const n = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
        if (n !== atRef.current) { atRef.current = n; setAt(n); }
      }}>
        <div className="hb-slide hb-a" role="group" aria-roledescription="slide" aria-label="1 / 2">
          <p className="hb-k"><Mark /> VIBEL</p>
          <h2>바이브 코딩으로 만든 것들이 모이는 곳</h2>
          <p className="hb-s">주소·코드를 넣으면 몇 초 만에 성적표</p>
          <div className="hb-acts">
            <Link href="/score" className="hb-gold">성적표 받기</Link>
            <Link href="/apps" className="hb-line">프로젝트 구경</Link>
          </div>
          {x(true)}
        </div>
        <div className="hb-slide hb-b" role="group" aria-roledescription="slide" aria-label="2 / 2">
          <div className="hb-tx">
            <p className="hb-k">VIBEL</p>
            <h2>자랑·질문·협업, 그리고 배포 전 성적표</h2>
          </div>
          <MiniCard />
          <div className="hb-acts">
            <Link href="/score" className="btn brand">성적표 받기</Link>
            <Link href="/apps" className="btn ghost">프로젝트 구경</Link>
          </div>
          {x(false)}
        </div>
      </div>
      <div className="hb-dots">
        {Array.from({ length: N }, (_, n) => (
          <button key={n} type="button" aria-label={`${n + 1}번째 배너`} aria-current={at === n ? "true" : undefined} onClick={() => go(n)}><span /></button>
        ))}
      </div>
    </section>
  );
}

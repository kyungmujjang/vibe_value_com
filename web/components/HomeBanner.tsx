"use client";
// 첫 화면 배너 (2026-12-02 사용자): 시안 A(홀로그램)·B(흰 카드 + 작은 성적표) 두 장을 옆으로 넘김.
// 손가락으로 밀기(scroll-snap)·점 단추, 7초마다 다음 장(누르거나 손대는 동안·탭이 숨으면 멈춤, 움직임 줄이기면 자동 넘김 없음).
// 순서: 1번은 운영자가 고름(운영 화면, lib/banner.ts). 닫기 없음 — 최소화(얇은 한 줄 = 늘 1번 내용, 다시 누르면 펼침). 기억하지 않음(쿠키·저장소 안 씀, 새로 들어오면 펼친 상태). 모서리는 직사각형.
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BANNER_TITLE, bannerOrder, type BannerKey } from "@/lib/bannerText";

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

export default function HomeBanner({ first = "A", canPost = false }: { first?: BannerKey; canPost?: boolean }) {
  // 처음 온 사람도 바로 프로젝트를 올리게 (2026-12-02 사용자) — 로그인 안 했으면 /apps/new가 로그인 → 돌아옴. 글쓰기가 꺼졌거나 정지 중이면 구경.
  const app = canPost ? { href: "/apps/new", label: "프로젝트 올리기" } : { href: "/apps", label: "프로젝트 구경" };
  const order = bannerOrder(first);
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [mini, setMini] = useState(false);
  const atRef = useRef(0);
  const hold = useRef(false);
  const still = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const go = (n: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: still.current ? "auto" : "smooth" });
  };

  useEffect(() => {
    still.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still.current) return;
    const t = setInterval(() => {
      if (hold.current || document.hidden || !track.current) return;
      go(atRef.current + 1); // 마지막 다음은 1번 복사본 → 멈추면 진짜 1번으로 순간 이동 (늘 같은 방향, 2026-12-02 사용자)
    }, EVERY);
    return () => clearInterval(t);
  }, []);

  if (mini) return (
    <button type="button" className={`hb hb-mini hb-mini-${order[0].toLowerCase()}`} aria-expanded="false" onClick={() => { atRef.current = 0; setAt(0); setMini(false); }}>
      <Mark size={14} />
      <span className="hb-mini-t">VIBEL · {BANNER_TITLE[order[0]]}</span>
      <svg className="hb-mini-i" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className="sr-only">배너 펼치기</span>
    </button>
  );
  const x = (light: boolean) => (
    <button type="button" className={`hb-x${light ? " light" : ""}`} aria-label="배너 작게" aria-expanded="true" onClick={() => setMini(true)}>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 9l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );

  const slides: Record<BannerKey, ReactNode> = {
    A: (<>
      <p className="hb-k"><Mark /> VIBEL</p>
      <h2>{BANNER_TITLE.A}</h2>
      <p className="hb-s">가입 없이 누구나 읽고 댓글 다는 열린 커뮤니티</p>
      <div className="hb-acts">
        <Link href="/score" className="hb-gold">성적표 받기</Link>
        <Link href={app.href} className="hb-line">{app.label}</Link>
      </div>
      {x(true)}
    </>),
    B: (<>
      <div className="hb-tx">
        <p className="hb-k">VIBEL</p>
        <h2>{BANNER_TITLE.B}</h2>
      </div>
      <MiniCard />
      <div className="hb-acts">
        <Link href="/score" className="btn brand">성적표 받기</Link>
        <Link href={app.href} className="btn ghost">{app.label}</Link>
      </div>
      {x(false)}
    </>),
  };

  return (
    <section className="hb" aria-roledescription="carousel" aria-label="VIBEL 소개"
      onPointerEnter={() => { hold.current = true; }} onPointerLeave={() => { hold.current = false; }}
      onFocus={() => { hold.current = true; }} onBlur={() => { hold.current = false; }}
      onTouchStart={() => { hold.current = true; }} onTouchEnd={() => { hold.current = false; }}>
      <div className="hb-track" ref={track} onScroll={(e) => {
        const el = e.currentTarget;
        const w = Math.max(1, el.clientWidth);
        const n = Math.round(el.scrollLeft / w);
        if (n !== atRef.current) { atRef.current = n; setAt(n % N); }
        // 복사본(1번)에 멈추면 진짜 1번으로 순간 이동 — 스크롤이 멈춘 뒤에 (scrollend가 없는 브라우저도 있어 잠깐 기다림)
        if (settle.current) clearTimeout(settle.current);
        settle.current = setTimeout(() => {
          if (Math.round(el.scrollLeft / w) >= N) { el.scrollTo({ left: 0, behavior: "auto" }); atRef.current = 0; setAt(0); }
        }, 140);
      }}>
        {order.map((k, n) => (
          <div key={k} className={`hb-slide hb-${k.toLowerCase()}`} role="group" aria-roledescription="slide" aria-label={`${n + 1} / ${N}`}>
            {slides[k]}
          </div>
        ))}
        <div className={`hb-slide hb-${order[0].toLowerCase()}`} aria-hidden="true" inert>{slides[order[0]]}</div>
      </div>
      <div className="hb-dots">
        {Array.from({ length: N }, (_, n) => (
          <button key={n} type="button" aria-label={`${n + 1}번째 배너`} aria-current={at === n ? "true" : undefined} onClick={() => go(n)}><span /></button>
        ))}
      </div>
    </section>
  );
}

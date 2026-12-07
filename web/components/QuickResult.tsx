"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { canShareImage, drawShareImage, saveImage, shareImage, type ShareGrade } from "@/lib/shareImage";
import { stashShot } from "@/lib/shotHandoff";

/** 첫 화면 사진 상태: 불러오는 중 / 받음 (못 찍으면 null로 숨김). 카드 밖에 따로 보여 줌 — 카드를 찍어 공유할 때 잘리지 않게 (2026-12-01 사용자). */
export type Shot = { state: "loading" } | { state: "ok"; src: string; blob: Blob; width: number | null } | { state: "none" };
// 무료 평가 결과 (2026-11-29, 2026-11-30 등급 옆 이유·날짜): 무엇이 문제인지만. 근거·위치·고치는 법은 유료 정밀 평가에서.
// 경보(지금 고칠 것) → 등급 묶음(등급이 나온 것만, 옆에 빠진 칸 이름) → 판정 못 한 묶음(흐리게) → 그 밖·다듬기(안 된 것만). 색은 검정·회색 + 문제만 버건디.
export type Grade = "S" | "A" | "B" | "C" | "F";
export type QuickResult = {
  mode: "quick_url" | "quick_code";
  alarms: { id: number; title: string; reissue: boolean }[];
  clear: boolean;
  blocked?: boolean;
  grades: { key: string; name: string; grade: Grade | null; why?: string }[];
  others: { name: string; ok: boolean }[];
  polish: { name: string; ok: boolean }[];
  sends?: { host: string; kind: string }[]; // 데이터 보내는 곳 (29번, 판정 없음) — 코드, 2026-12-07부터 배포 주소도
  sends_more?: number;
};

// 카드 뒷면에 보이는 경보 (lib/check/quick.ts·scanner/quick.py BACK_ALARMS와 같게 — 무거운 점검기를 화면에 끌어오지 않으려고 따로 둠)
const BACK_ALARMS = [9];
const SENDS_SHOWN = 8;
const ORDER: Record<string, number> = { F: 0, C: 1, B: 2, A: 3, S: 4, null: 5 };
/** 배포 주소: 첫 화면 사진을 찍을 때 잰 문서 폭으로 "휴대폰 화면" 묶음 (2026-12-01, 23번 무료). 사진을 기다리는 동안은 안 보임. */
export function withMobile(r: QuickResult, shot: Shot | null, deviceWidth = 390): QuickResult {
  if (r.mode !== "quick_url" || !shot || shot.state === "loading") return r;
  const w = shot.state === "ok" ? shot.width : null;
  const g = { key: "mobile", name: "휴대폰 화면", grade: (w === null ? null : w > deviceWidth ? "B" : "A") as Grade | null, why: w !== null && w > deviceWidth ? "가로 넘침" : "" };
  const grades = [...r.grades.filter((x) => x.key !== "mobile"), g].sort((a, b) => ORDER[String(a.grade)] - ORDER[String(b.grade)]);
  return { ...r, grades };
}

const today = () => { const d = new Date(); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };

/** canShare(앱 등록이 열려 있음)면 결과 아래 "프로젝트에 올리기" → 앱 글쓰기. 배포 주소 평가면 shareUrl을 채워 넘김 (2026-11-30 사용자 결정: 코드 평가도 버튼).
 *  등급이 안 나온 묶음(무료에서 판정 못 함)은 숨기지 않고 흐리게 "확인 못 함" — 안 본 것이 "문제 없음"으로 읽히지 않게 (2026-11-30, 2026-12-01 유료 출시 보류로 "정밀 채점에서" → "확인 못 함"). */
/** 공유 미리보기 창: 그려진 성적표 이미지를 먼저 보여 주고 공유·저장 (2026-12-01 사용자 결정). Esc·바깥 누르면 닫힘. */
function SharePreview({ blob, onClose }: { blob: Blob; onClose: () => void }) {
  const [src] = useState(() => URL.createObjectURL(blob));
  const [canNative] = useState(() => canShareImage(blob));
  const [done, setDone] = useState<"" | "share" | "save">("");
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); URL.revokeObjectURL(src); };
  }, [onClose, src]);
  return (
    <div className="sp-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sp" role="dialog" aria-modal="true" aria-label="공유할 성적표 이미지">
        <button ref={closeRef} type="button" className="sp-x" aria-label="닫기" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sp-img" src={src} alt="성적표 이미지" />
        <div className="sp-acts">
          {canNative && <button type="button" className="btn sp-go" onClick={async () => { if (await shareImage(blob)) setDone("share"); }}>{done === "share" ? "공유됨" : "공유"}</button>}
          <button type="button" className={`btn${canNative ? " ghost" : " sp-go"}`} onClick={() => { saveImage(blob); setDone("save"); }}>{done === "save" ? "저장됨" : "저장"}</button>
        </div>
      </div>
    </div>
  );
}

/** 결과 아래 버튼 (2026-11-30 사용자 결정: 결과가 좋든 나쁘든 항상) — 공유(미리보기 → 공유·저장) · 프로젝트에 올리기(글쓰기가 열려 있을 때).
 *  "다시 받기"는 위 입력칸의 "성적표 받기" 버튼이 바뀌어 맡음 (2026-12-01 사용자 결정, 아래 따로 두지 않음). */
function ResultActions({ grades, uploadHref, shotBlob }: { grades: ShareGrade[]; uploadHref: string; shotBlob?: Blob }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  return (
    <div className="qr-acts">
      <button type="button" className="btn ghost" disabled={busy}
        onClick={async () => { setBusy(true); try { setBlob(await drawShareImage(grades)); } catch { /* 그대로 두면 다시 누름 */ } finally { setBusy(false); } }}>
        공유
      </button>
      {uploadHref && (
        // 첫 화면 사진이 있으면 글쓰기 사진 칸으로 넘김 (lib/shotHandoff.ts)
        <button type="button" className="btn ghost" onClick={async () => { if (shotBlob) await stashShot(shotBlob).catch(() => undefined); router.push(uploadHref); }}>프로젝트에 올리기</button>
      )}
      {blob && <SharePreview blob={blob} onClose={() => setBlob(null)} />}
    </div>
  );
}

/** 좋음 ✓ / 나쁨 ✕ 표시 (직접 그린 SVG) */
function Mark({ ok }: { ok: boolean }) {
  return (
    <svg className={`qr-mark ${ok ? "ok" : "bad"}`} width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <circle cx="11" cy="11" r="10" />
      {ok ? <path d="M6.5 11.5l3 3 6-6.5" /> : <path d="M7.5 7.5l7 7M14.5 7.5l-7 7" />}
    </svg>
  );
}

/** 반짝이 (네 갈래 별, 직접 그린 SVG) */
function Spark({ className }: { className: string }) {
  return <svg className={`qr-spark ${className}`} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c.9 6.4 5 10.6 12 12-7 1.4-11.1 5.6-12 12-.9-6.4-5-10.6-12-12C7 10.6 11.1 6.4 12 0z" /></svg>;
}

// 홀로그램 성적표 (2026-11-30 사용자 결정 "웹/공유카드 모두 화려하게"): 공유 이미지(lib/shareImage.ts)와 같은 모양.
// 짙은 버건디 + 사선 빛줄기 + 금테, 등급마다 효과 — S 무지개·반짝이, A 금, B 은, C 동, F 빨간 경고 줄무늬.
export default function QuickResultView({ result, target, shareUrl = "", canShare = false, shot = null }: { result: QuickResult; target: string; shareUrl?: string; canShare?: boolean; shot?: Shot | null }) {
  const graded = result.grades.filter((g) => g.grade);
  const unjudged = result.grades.filter((g) => !g.grade);
  const misc = [...result.others, ...result.polish].filter((o) => !o.ok);
  const [date] = useState(today);
  // 카드 뒷면 (2026-12-01 사용자): 9번 인젝션 경보 + 데이터 보내는 곳. 2026-12-07 사용자: 모든 성적표에 뒷면 — 둘 다 없으면 큰 로고
  const backAlarms = result.alarms.filter((a) => BACK_ALARMS.includes(a.id));
  const frontAlarms = result.alarms.filter((a) => !BACK_ALARMS.includes(a.id));
  const sends = result.sends ?? [];
  // 뒷면 칩은 8곳까지(두 칸 × 4줄, 앞면 높이 안에), 나머지는 "그 밖에 n곳" (2026-12-01)
  const shown = sends.slice(0, SENDS_SHOWN);
  const more = sends.length - shown.length + (result.sends_more ?? 0);
  const hasBack = true;
  const emptyBack = backAlarms.length === 0 && sends.length === 0;
  const [flipped, setFlipped] = useState(false);
  const flip = () => { if (hasBack) setFlipped((f) => !f); };
  const top = (
    <div className="qr-top">
      <span className="qr-logo" aria-hidden="true" /><span className="qr-brand">VIBEL</span>
      <span className="qr-date">{date}</span>
      {hasBack && (
        // 뒤집기 단추 (카드 어디를 눌러도 뒤집힘, 키보드는 이 단추로). 뒷면에 경보가 있으면 버건디 점
        <button type="button" className="qr-flipbtn" aria-label={flipped ? "앞면 보기" : "뒷면 보기"} aria-pressed={flipped}
          onClick={(e) => { e.stopPropagation(); flip(); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.6M20 4v4.6h-4.6M20 12a8 8 0 0 1-13.7 5.6L4 15.4M4 20v-4.6h4.6" /></svg>
          {!flipped && backAlarms.length > 0 && <i className="qr-flipdot" />}
        </button>
      )}
    </div>
  );
  return (
    <>
      <div className={`qr-flip${hasBack ? " can" : ""}${flipped ? " flipped" : ""}`} onClick={flip}>
        <div className="qr-flipper">
          <section className="qr holo qr-face qr-front" aria-label="성적표" aria-hidden={flipped}>
            {top}
            <div className="qr-title">성적표</div>
            <h2 className="qr-h">{target}</h2>
            {result.blocked && <div className="qr-note">자동 채점을 막은 사이트</div>}
            {frontAlarms.map((a) => (
              <div key={a.id} className="qr-al"><Mark ok={false} /><b>{a.title}{a.reissue ? " · 재발급" : ""}</b></div>
            ))}
            {/* 좋은지 나쁜지 바로 보이게 (2026-12-01 사용자): 초록 ✓ "없음" / 경보는 빨간 ✕ */}
            {result.clear && !result.blocked && <div className="qr-good"><Mark ok /><b>키·DB 노출 없음</b></div>}
            <div className="qr-tiles">
              {graded.map((g, i) => (
                <div key={g.key} className={`qr-tile qr-t-${g.grade}`} style={{ animationDelay: `${i * 90}ms` }}>
                  <span className="qr-g">{g.grade}</span>
                  {g.grade === "S" && <><Spark className="sp1" /><Spark className="sp2" /><Spark className="sp3" /></>}
                  {g.grade === "A" && <Spark className="sp1" />}
                  <span className="qr-tx">
                    <span className="qr-n">{g.name}</span>
                    {g.why && <span className="qr-m">{g.why}</span>}
                  </span>
                </div>
              ))}
              {unjudged.map((g) => (
                <div key={g.key} className="qr-tile qr-t-na">
                  <span className="qr-g">?</span>
                  <span className="qr-tx"><span className="qr-n">{g.name}</span><span className="qr-m">확인 못 함</span></span>
                </div>
              ))}
            </div>
            {misc.length > 0 && (
              <ul className="qr-misc">
                {misc.map((o) => <li key={o.name}><span>{o.name}</span><b>{o.name === "내 개인정보" || o.name === "넓은 권한" ? "있음" : "안 됨"}</b></li>)}
              </ul>
            )}
          </section>
          {hasBack && (
            <section className={`qr holo qr-face qr-back${emptyBack ? " qr-back-empty" : ""}`} aria-label="성적표 뒷면" aria-hidden={!flipped}>
              {/* 은색 뒷면 (2026-12-01 사용자): "뒷면" 제목 없음, 경보는 빨간 ✕ 대신 "주의" */}
              {top}
              <h2 className="qr-h">{target}</h2>
              {backAlarms.map((a) => (
                <div key={a.id} className="qr-al qr-caution"><span className="qr-chip">주의</span><b>{a.title}</b></div>
              ))}
              {sends.length > 0 && (
                // 데이터 보내는 곳 (29번): 판정 없이 호스트·분류만 — 처리방침의 외부 전송·위탁 항목과 맞춰 볼 때
                <div className="qr-sends">
                  <div className="qr-sh">데이터 보내는 곳</div>
                  <ul className="qr-misc">
                    {shown.map((x) => <li key={x.host}><span className="qr-host">{x.host}</span><b>{x.kind}</b></li>)}
                    {more > 0 && <li className="qr-more"><span>그 밖에 {more}곳</span></li>}
                  </ul>
                </div>
              )}
              {emptyBack && (
                // 뒷면에 적을 게 없으면 로고만 (2026-12-07 사용자)
                <div className="qr-backlogo" aria-hidden="true"><span className="qr-logo" /><span className="qr-brand">VIBEL</span></div>
              )}
            </section>
          )}
        </div>
      </div>
      <ResultActions grades={graded.map((g) => ({ name: g.name, grade: g.grade as string }))}
        uploadHref={canShare ? (shareUrl ? `/apps/new?url=${encodeURIComponent(shareUrl)}` : "/apps/new") : ""} shotBlob={shot?.state === "ok" ? shot.blob : undefined} />
    </>
  );
}

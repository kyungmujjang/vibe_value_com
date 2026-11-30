"use client";
import Link from "next/link";
import { useState } from "react";
import { shareGrades, type ShareGrade } from "@/lib/shareImage";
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
};

const today = () => { const d = new Date(); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };

/** canShare(앱 등록이 열려 있음)면 결과 아래 "프로젝트에 올리기" → 앱 글쓰기. 배포 주소 평가면 shareUrl을 채워 넘김 (2026-11-30 사용자 결정: 코드 평가도 버튼).
 *  등급이 안 나온 묶음(무료에서 판정 못 함)은 숨기지 않고 흐리게 "정밀 평가에서" — 안 본 것이 "문제 없음"으로 읽히지 않게 (2026-11-30). */
/** 결과 아래 버튼 세 개 (2026-11-30 사용자 결정: 결과가 좋든 나쁘든 항상) — 공유(등급만 그린 이미지) · 프로젝트에 올리기(글쓰기가 열려 있을 때) · 다시 평가. */
function ResultActions({ grades, uploadHref, onRetry }: { grades: ShareGrade[]; uploadHref: string; onRetry?: () => void }) {
  const [state, setState] = useState<"" | "busy" | "done">("");
  return (
    <div className="qr-acts">
      <button type="button" className="btn ghost" disabled={state === "busy"}
        onClick={async () => { setState("busy"); try { setState((await shareGrades(grades)) ? "done" : ""); } catch { setState(""); } }}>
        {state === "done" ? "공유됨" : "공유"}
      </button>
      {uploadHref && <Link href={uploadHref} className="btn ghost">프로젝트에 올리기</Link>}
      {onRetry && <button type="button" className="btn ghost" onClick={onRetry}>다시 평가</button>}
    </div>
  );
}

export default function QuickResultView({ result, target, shareUrl = "", canShare = false, onRetry }: { result: QuickResult; target: string; shareUrl?: string; canShare?: boolean; onRetry?: () => void }) {
  const graded = result.grades.filter((g) => g.grade);
  const unjudged = result.grades.filter((g) => !g.grade);
  const misc = [...result.others, ...result.polish].filter((o) => !o.ok);
  const [date] = useState(today);
  return (
    <section className="qr" aria-label="평가 결과">
      <h2 className="qr-h">{target}</h2>
      <div className="qr-date">{date}</div>
      {result.blocked && <div className="qr-ok qr-first qr-mut">자동 평가를 막은 사이트</div>}
      {result.alarms.map((a, i) => (
        <div key={a.id} className="qr-al"><b>{a.title}{a.reissue ? " · 재발급" : ""}</b></div>
      ))}
      {result.clear && !result.blocked && <div className="qr-ok qr-first">키·DB 노출 못 찾음</div>}
      {graded.map((g) => (
        <div key={g.key} className="qr-row">
          <span className={`qr-g${g.grade === "F" ? " qr-f" : ""}`}>{g.grade}</span>
          <span className="qr-n">{g.name}</span>
          {g.why && <span className={`qr-m${g.grade === "F" ? " qr-bad" : ""}`}>{g.why}</span>}
        </div>
      ))}
      {unjudged.map((g) => (
        <div key={g.key} className="qr-row qr-na">
          <span className="qr-g" />
          <span className="qr-n">{g.name}</span>
          <span className="qr-m">정밀 평가에서</span>
        </div>
      ))}
      {misc.map((o) => (
        <div key={o.name} className="qr-row">
          <span className="qr-g" />
          <span className="qr-n">{o.name}</span>
          <span className="qr-m">{o.name === "내 개인정보" || o.name === "넓은 권한" ? "있음" : "안 됨"}</span>
        </div>
      ))}
      <ResultActions grades={graded.map((g) => ({ name: g.name, grade: g.grade as string }))}
        uploadHref={canShare ? (shareUrl ? `/apps/new?url=${encodeURIComponent(shareUrl)}` : "/apps/new") : ""} onRetry={onRetry} />
    </section>
  );
}

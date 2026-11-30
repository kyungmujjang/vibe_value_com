"use client";
import Link from "next/link";
import { useState } from "react";
// 무료 평가 결과 (2026-11-29, 2026-11-30 등급 옆 이유·날짜·결과 이상함): 무엇이 문제인지만. 근거·위치·고치는 법은 유료 정밀 평가에서.
// 경보(지금 고칠 것) → 등급 묶음(등급이 나온 것만, 옆에 빠진 칸 이름) → 그 밖·다듬기(안 된 것만). 색은 검정·회색 + 문제만 버건디.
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

/** "결과 이상함": 평가 종류·호스트·묶음 등급만 보냄 (코드는 안 보냄). 상태는 버튼 글자로만. */
function Feedback({ result, target }: { result: QuickResult; target: string }) {
  const [state, setState] = useState<"" | "busy" | "sent">("");
  return (
    <button type="button" className="linkbtn small qr-fb" disabled={state !== ""}
      onClick={async () => {
        setState("busy");
        const res = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: result.mode, target: result.mode === "quick_url" ? target : undefined, grades: result.grades.map((g) => ({ key: g.key, grade: g.grade })) }) }).catch(() => null);
        setState(res?.ok ? "sent" : "");
      }}>{state === "sent" ? "보냄" : "결과 이상함"}</button>
  );
}

/** shareUrl이 있으면(배포 주소 평가 + 글쓰기가 열려 있을 때) 프로젝트 글쓰기로 바로 이어짐. */
export default function QuickResultView({ result, target, shareUrl = "" }: { result: QuickResult; target: string; shareUrl?: string }) {
  const graded = result.grades.filter((g) => g.grade);
  const misc = [...result.others, ...result.polish].filter((o) => !o.ok);
  const [date] = useState(today);
  return (
    <section className="qr" aria-label="평가 결과">
      <h2 className="qr-h">{target}</h2>
      <div className="qr-date">{date}</div>
      {result.blocked && <div className="qr-ok qr-first qr-mut">자동 평가를 막은 사이트</div>}
      {result.alarms.map((a, i) => (
        <div key={a.id} className={`qr-al${i === 0 ? " qr-first" : ""}`}><b>{a.title}{a.reissue ? " · 재발급" : ""}</b></div>
      ))}
      {result.clear && !result.blocked && <div className="qr-ok qr-first">키·DB 노출 못 찾음</div>}
      {graded.map((g) => (
        <div key={g.key} className="qr-row">
          <span className={`qr-g${g.grade === "F" ? " qr-f" : ""}`}>{g.grade}</span>
          <span className="qr-n">{g.name}</span>
          {g.why && <span className={`qr-m${g.grade === "F" ? " qr-bad" : ""}`}>{g.why}</span>}
        </div>
      ))}
      {misc.map((o) => (
        <div key={o.name} className="qr-row">
          <span className="qr-g" />
          <span className="qr-n">{o.name}</span>
          <span className="qr-m qr-bad">{o.name === "내 개인정보" || o.name === "넓은 권한" ? "있음" : "안 됨"}</span>
        </div>
      ))}
      <div className="qr-foot"><Feedback result={result} target={target} /></div>
      {shareUrl && !result.blocked && <Link href={`/apps/new?url=${encodeURIComponent(shareUrl)}`} className="btn qr-share">프로젝트 글로 올리기</Link>}
    </section>
  );
}

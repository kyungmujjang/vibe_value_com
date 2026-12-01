"use client";
// 작성자 이름 (2026-12-02): 보통은 "이 사람 글" 검색 링크. 운영자에게는 이름을 누르면 패널 → 이 사람 글 보기 + 이용 정지(30분·1일·30일·영구, 사유 필수).
// userId는 운영자 화면에서만 넘어옴 (다른 사람에겐 회원 번호를 내보내지 않음).
import Link from "next/link";
import { useState } from "react";
import { BAN_PERIODS, BAN_REASONS, type BanPeriod, type BanReason } from "@/lib/banText";

// 손님(2026-12-02): commentId를 넘기면 손님 이름(손님1 등) → 패널에서 그 댓글의 IP 해시로 정지 (IP 해시는 서버에서만 찾음)
export default function AuthorTag({ nickname, userId, commentId, tag, className = "member" }: { nickname: string; userId?: string; commentId?: number; tag?: number | null; className?: string }) {
  const href = `/?by=author&q=${encodeURIComponent(nickname)}`;
  const [open, setOpen] = useState(false);
  const label = <>{nickname}{tag ? <span className="tag">{tag}</span> : null}</>;
  if (!userId && !commentId) return commentId === undefined && tag === undefined ? <Link href={href} className={className}>{nickname}</Link> : <span className={className}>{label}</span>;
  return (
    <>
      <button type="button" className={`${className} who-btn`} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <BanPanel target={userId ? { userId } : { commentId: commentId! }} href={userId ? href : null} />}
    </>
  );
}

function BanPanel({ target, href }: { target: { userId: string } | { commentId: number }; href: string | null }) {
  const [period, setPeriod] = useState<BanPeriod | "">("");
  const [reason, setReason] = useState<BanReason | "">("");
  const [state, setState] = useState<"" | "busy" | "done" | "failed">("");
  return (
    <span className="ban-box" role="group" aria-label="운영자 메뉴">
      {href ? <Link href={href}>이 사람 글 보기</Link> : <span className="small">손님 · 이 IP에서 댓글·추천·신고 막힘</span>}
      <span className="ban-row" role="group" aria-label="정지 기간">
        {(Object.keys(BAN_PERIODS) as BanPeriod[]).filter((p) => !("commentId" in target) || p !== "forever").map((p) => ( // 손님은 최대 30일 (2026-12-02)
          <button key={p} type="button" aria-pressed={period === p} disabled={state === "done"} onClick={() => setPeriod(p)}>{BAN_PERIODS[p]}</button>
        ))}
      </span>
      <select className="input" value={reason} disabled={state === "done"} onChange={(e) => setReason(e.target.value as BanReason)} aria-label="정지 사유">
        <option value="">사유 고르기</option>
        {BAN_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <button type="button" className="btn brand" disabled={!period || !reason || state === "busy" || state === "done"} style={{ minHeight: 44 }}
        onClick={async () => {
          setState("busy");
          const r = await fetch("/api/mod/ban", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...target, period, reason }) }).catch(() => null);
          setState(r?.ok ? "done" : "failed");
        }}>{state === "done" ? "정지됨" : state === "busy" ? "정지 중" : state === "failed" ? "다시 정지" : period ? `${BAN_PERIODS[period as BanPeriod]} 정지` : "정지"}</button>
    </span>
  );
}

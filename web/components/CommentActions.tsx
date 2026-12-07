"use client";
import HideButton from "./HideButton";
import PurgeButton from "./PurgeButton";
import { useRouter } from "next/navigation";
import { useState } from "react";
import CommentForm, { userFixable } from "./CommentForm";
import { ReportForm } from "./ReportButton";

/** 댓글 수정·삭제 양식: 비회원 댓글은 작성 때 정한 비밀번호로, 회원 본인 댓글(member)은 로그인으로 확인 (2026-11-30).
 *  서버 쪽 실패는 글자 없이 버튼이 "다시 수정·삭제", 비밀번호 틀림 같은 입력 오류만 짧게. */
function EditForm({ id, body, member, mode, onClose }: { id: number; body: string; member: boolean; mode: "edit" | "delete"; onClose: () => void }) {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [text, setText] = useState(body);
  const [msg, setMsg] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "delete" && !window.confirm("삭제하시겠습니까?")) return; // 2026-12-07 사용자
    setBusy(true);
    setMsg("");
    setFailed(false);
    const payload = mode === "edit" ? { body: text, ...(member ? {} : { password: pw }) } : member ? {} : { password: pw };
    try {
      const res = await fetch(`/api/comments/${id}`, {
        method: mode === "edit" ? "PATCH" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const wrongPw = res.status === 403 && /비밀번호/.test(data.error || "");
        if ((userFixable(res.status, data.error) || wrongPw) && data.error) setMsg(data.error);
        else setFailed(true);
      } else {
        onClose();
        router.refresh();
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const label = mode === "edit" ? "수정" : "삭제";
  const ready = (member || pw.length >= 4) && (mode !== "edit" || text.trim().length > 0);
  return (
    <form onSubmit={submit} className="c-edit">
      {mode === "edit" && (
        <textarea className="input" rows={3} maxLength={400} value={text} onChange={(e) => { setText(e.target.value); setMsg(""); }} aria-label="수정할 댓글" />
      )}
      <div className="inline">
        {!member && (
          <input className="input" type="password" autoComplete="current-password" placeholder="비밀번호" value={pw} maxLength={64}
            onChange={(e) => { setPw(e.target.value); setMsg(""); }} aria-label="댓글 비밀번호" />
        )}
        <button type="submit" className="btn" disabled={busy || !ready}>{failed ? `다시 ${label}` : label}</button>
        <button type="button" className="btn ghost" onClick={onClose}>취소</button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

/** 댓글 하나의 "⋯" 메뉴 (2026-11-30 사용자 결정): 누르면 신고·수정·삭제가 펼쳐짐. 양식은 댓글 본문 아래에 열림.
 *  canEdit: "anon"(비회원 댓글, 비밀번호) · "member"(내 회원 댓글) · null(남의 회원 댓글 — 신고만). */
export default function CommentMenu({ id, body, canEdit, admin = false, hidden = false, reply }: {
  id: number; body: string; canEdit: "anon" | "member" | null; admin?: boolean; hidden?: boolean;
  reply?: { postId: number; siteKey: string; member: string | null } | null; // 답글 달 수 있으면 (2026-12-02, 숨긴 글·정지 중이면 없음)
}) {
  const [state, setState] = useState<"" | "menu" | "report" | "edit" | "delete" | "reply">("");
  const [reported, setReported] = useState(false);
  const close = () => setState("");
  return (
    <>
      <span className="c-ctl">
        {state === "menu" ? (
          <span className="c-acts">
            {reply && <button type="button" onClick={() => setState("reply")}>답글</button>}
            <button type="button" disabled={reported} onClick={() => setState("report")}>{reported ? "신고됨" : "신고"}</button>
            {canEdit && <button type="button" onClick={() => setState("edit")}>수정</button>}
            {canEdit && <button type="button" onClick={() => setState("delete")}>삭제</button>}
            {admin && <HideButton target="comment" id={id} hidden={hidden} />}
            {admin && <PurgeButton target="comment" id={id} label="삭제" />}
            <button type="button" aria-label="메뉴 닫기" onClick={close}>
              <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </span>
        ) : (
          <span className="c-acts">
            <button type="button" aria-label="댓글 메뉴" aria-expanded={state !== ""} onClick={() => setState(state === "" ? "menu" : "")}>
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="4.5" cy="10" r="1.6" fill="currentColor" /><circle cx="10" cy="10" r="1.6" fill="currentColor" /><circle cx="15.5" cy="10" r="1.6" fill="currentColor" /></svg>
            </button>
          </span>
        )}
      </span>
      {state === "reply" && reply && <div className="c-form"><CommentForm {...reply} parentId={id} onDone={close} onCancel={close} /></div>}
      {state === "report" && <div className="c-form"><ReportForm target="comment" targetId={id} onDone={() => { setReported(true); close(); }} onCancel={close} /></div>}
      {(state === "edit" || state === "delete") && canEdit && (
        <div className="c-form"><EditForm id={id} body={body} member={canEdit === "member"} mode={state} onClose={close} /></div>
      )}
    </>
  );
}

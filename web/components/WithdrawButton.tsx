"use client";
// 회원 탈퇴 (2026-12-01 사용자): "회원 탈퇴"를 누르면 안내가 펼쳐지고, 확인 칸에 체크해야 "탈퇴"가 켜짐.
// 안내는 ~ㅂ니다체. 확인 칸은 법적 의무가 아니라 "남은 글은 탈퇴 뒤 못 지움"을 읽었다는 표시 — 한 번이면 되게(가입보다 어렵지 않게, 개인정보보호법 38조④).
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

export default function WithdrawButton() {
  const [open, setOpen] = useState(false);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const boxId = useId();
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (open) headRef.current?.focus(); }, [open]);
  if (!open) return <button type="button" className="btn ghost" style={{ minHeight: 44 }} onClick={() => setOpen(true)}>회원 탈퇴</button>;
  return (
    <section className="leave" aria-labelledby={`${boxId}-h`}>
      <h3 id={`${boxId}-h`} ref={headRef} tabIndex={-1}>탈퇴하기 전에 확인해 주십시오</h3>
      <ul>
        <li>탈퇴하면 로그인 계정과 이메일이 바로 삭제됩니다.</li>
        <li><b>쓴 글·댓글·사진은 삭제되지 않고, 작성자 닉네임도 그대로 남습니다.</b> 닉네임 옆에 &ldquo;탈퇴&rdquo;가 표시됩니다.</li>
        <li>지우고 싶은 글과 댓글은 탈퇴하기 전에 직접 삭제해 주십시오. 왼쪽 게시판 목록의 <Link href="/mine">내 게시물</Link>에서 모아 볼 수 있습니다.</li>
        <li>탈퇴한 뒤에는 본인이 쓴 글인지 확인할 방법이 없어, 남은 글의 삭제 요청을 받을 수 없습니다.</li>
        <li>같은 계정으로 다시 가입하면 새 회원이 되며, 예전 글과는 연결되지 않습니다.</li>
        <li>로그인 기록(시각·접속 IP)은 부정 이용 확인을 위해 180일 동안 보관한 뒤 삭제합니다(<Link href="/privacy#p2">개인정보처리방침 2번</Link>).</li>
        <li>GitHub·카카오·구글에 남은 VIBEL 연결은 각 서비스의 계정 설정에서 해제할 수 있습니다.</li>
      </ul>
      <label className="leave-ok">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>위 주의사항을 모두 읽었고, 탈퇴 뒤에는 남은 글·댓글을 지울 수 없다는 것을 확인했습니다.</span>
      </label>
      <div className="leave-acts">
        <button type="button" className="btn ghost" disabled={busy} onClick={() => { setOpen(false); setOk(false); setFailed(false); }}>취소</button>
        <button type="button" className="btn brand" disabled={!ok || busy} aria-busy={busy}
          onClick={async () => {
            setBusy(true);
            const res = await fetch("/api/profile", { method: "DELETE" }).catch(() => null);
            if (res?.ok) { window.location.href = "/"; return; }
            setBusy(false); setFailed(true);
          }}>{busy ? "탈퇴 중" : failed ? "다시 탈퇴" : "탈퇴"}</button>
      </div>
    </section>
  );
}

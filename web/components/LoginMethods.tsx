"use client";
// 내 정보 · 로그인 수단 (2026-12-01): 연결된 수단 + 연결·해제. 해제는 두 번 눌러 확인, 마지막 하나는 해제 불가(버튼 꺼짐).
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Row = { provider: string; name: string; identityId: string | null; canLink: boolean };

function Unlink({ id, last }: { id: string; last: boolean }) {
  const router = useRouter();
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 4000); return () => clearTimeout(t); }, [arm]);
  return (
    <span className="c-acts">
      <button type="button" className={arm ? "danger" : ""} disabled={busy || last}
        onClick={async () => {
          if (!arm) { setArm(true); return; }
          setBusy(true);
          const r = await fetch("/api/auth/unlink", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identityId: id }) }).catch(() => null);
          setBusy(false); setArm(false);
          if (r?.ok) router.refresh(); else setFailed(true);
        }}>{last ? "마지막 수단" : arm ? "해제 확인" : failed ? "다시 해제" : "해제"}</button>
    </span>
  );
}

export default function LoginMethods({ rows, linkFailed }: { rows: Row[]; linkFailed: boolean }) {
  const linked = rows.filter((r) => r.identityId).length;
  return (
    <>
      <ul className="methods">
        {rows.map((r) => (
          <li key={r.provider}>
            <span className="m-name">{r.name}</span>
            {r.identityId ? (
              <><span className="m-on">연결됨</span><Unlink id={r.identityId} last={linked < 2} /></>
            ) : r.canLink ? (
              <form action="/auth/link" method="post" className="c-acts">
                <input type="hidden" name="provider" value={r.provider} />
                <button type="submit">연결</button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
      {linkFailed && <span className="err" role="alert">연결 실패 · 이미 다른 회원에 연결된 계정일 수 있음</span>}
    </>
  );
}

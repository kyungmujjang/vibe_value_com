"use client";
// 내 정보 · 로그인 수단 (2026-12-01, 시안 A): 한 줄에 로고·영어 이름·상태, 오른쪽에 "연결"(검정)·"해제"(회색).
// 해제는 두 번 눌러 확인, 마지막 하나는 해제 불가(버튼 꺼짐 "마지막 수단").
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandIcon, BrandName, type Brand } from "./BrandMark";

type Row = { provider: Brand; identityId: string | null; canLink: boolean };

function Unlink({ id, last }: { id: string; last: boolean }) {
  const router = useRouter();
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 4000); return () => clearTimeout(t); }, [arm]);
  return (
    <button type="button" className={`m-btn ${arm ? "arm" : "off"}`} disabled={busy || last}
      onClick={async () => {
        if (!arm) { setArm(true); return; }
        setBusy(true);
        const r = await fetch("/api/auth/unlink", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identityId: id }) }).catch(() => null);
        setBusy(false); setArm(false);
        if (r?.ok) router.refresh(); else setFailed(true);
      }}>{last ? "마지막 수단" : busy ? "해제 중" : arm ? "해제 확인" : failed ? "다시 해제" : "해제"}</button>
  );
}

export default function LoginMethods({ rows, linkFailed }: { rows: Row[]; linkFailed: boolean }) {
  const linked = rows.filter((r) => r.identityId).length;
  return (
    <>
      <ul className="methods">
        {rows.map((r) => (
          <li key={r.provider}>
            <span className={`m-ic m-${r.provider}`}><BrandIcon brand={r.provider} size={r.provider === "kakao" ? 24 : 22} /></span>
            <span className="m-t">
              <BrandName brand={r.provider} />
              {r.identityId ? <span className="m-on"><i aria-hidden="true" />연결됨</span> : <span className="m-off">연결 안 됨</span>}
            </span>
            {r.identityId ? <Unlink id={r.identityId} last={linked < 2} /> : r.canLink ? (
              <form action="/auth/link" method="post">
                <input type="hidden" name="provider" value={r.provider} />
                <button type="submit" className="m-btn go">연결</button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
      {linkFailed && <span className="err" role="alert">연결 실패 · 이미 다른 회원에 연결된 계정일 수 있음</span>}
    </>
  );
}

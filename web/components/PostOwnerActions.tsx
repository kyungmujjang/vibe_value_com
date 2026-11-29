"use client";
// 내 글: 수정(올린 뒤 5분 안에만 보임) · 삭제(한 번 더 눌러야 지워짐 — 버튼 글자가 "삭제 확인"으로 바뀜, 안내 문구 없음).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function PostOwnerActions({ id, canEdit, back }: { id: number; canEdit: boolean; back: string }) {
  const router = useRouter();
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 4000); return () => clearTimeout(t); }, [arm]);
  return (
    <>
      {canEdit && <Link href={`/p/${id}/edit`} className="small">수정</Link>}
      <button type="button" className={`linkbtn small${arm ? " danger" : ""}`} disabled={busy}
        onClick={async () => {
          if (!arm) { setArm(true); return; }
          setBusy(true);
          const res = await fetch(`/api/posts/${id}`, { method: "DELETE" }).catch(() => null);
          setBusy(false); setArm(false);
          if (res?.ok) { router.push(back); router.refresh(); }
        }}>{arm ? "삭제 확인" : "삭제"}</button>
    </>
  );
}

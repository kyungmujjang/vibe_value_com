"use client";
// 내 글: 수정(언제든, 숨긴 글 빼고) · 삭제(2026-12-07 사용자: "삭제하시겠습니까?" 확인 창에서 확인해야 지워짐).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PostOwnerActions({ id, canEdit, back }: { id: number; canEdit: boolean; back: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <span className="c-acts">
      {canEdit && <Link href={`/p/${id}/edit`}>수정</Link>}
      <button type="button" disabled={busy}
        onClick={async () => {
          if (!window.confirm("삭제하시겠습니까?")) return;
          setBusy(true);
          const res = await fetch(`/api/posts/${id}`, { method: "DELETE" }).catch(() => null);
          setBusy(false);
          if (res?.ok) { router.push(back); router.refresh(); }
        }}>삭제</button>
    </span>
  );
}

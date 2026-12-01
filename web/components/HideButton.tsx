"use client";
// 운영자 숨김·되살리기 단추 (2026-12-01). 버튼 옆 문구 없이 버튼 글자만 바뀜.
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function HideButton({ target, id, hidden, after }: { target: "post" | "comment"; id: number; hidden: boolean; after?: string }) {
  const router = useRouter();
  const [state, setState] = useState(hidden);
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className={state ? "" : "danger"} disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await fetch("/api/mod", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, id, hide: !state }) }).catch(() => null);
        setBusy(false);
        if (res?.ok || res?.status === 409) { setState(!state); if (after && !state) router.push(after); router.refresh(); }
      }}>{state ? "되살리기" : "숨김"}</button>
  );
}

"use client";
// 운영 화면: 첫 화면 배너 1번 고르기 (2026-12-02). 고른 것은 버튼 색으로, 실패하면 "다시".
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BANNER_KEYS, BANNER_TITLE, type BannerKey } from "@/lib/bannerText";

export default function BannerOrder({ first }: { first: BannerKey }) {
  const router = useRouter();
  const [busy, setBusy] = useState<BannerKey | "">("");
  const [failed, setFailed] = useState<BannerKey | "">("");
  const pick = async (k: BannerKey) => {
    setBusy(k); setFailed("");
    const r = await fetch("/api/mod/banner", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ first: k }) }).catch(() => null);
    setBusy("");
    if (r?.ok) router.refresh(); else setFailed(k);
  };
  return (
    <div className="banner-order" role="radiogroup" aria-label="1번 배너">
      {BANNER_KEYS.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={first === k} className={`btn ${first === k ? "" : "ghost"}`}
          disabled={!!busy} onClick={() => { if (first !== k) pick(k); }}>
          {busy === k ? "바꾸는 중" : `${failed === k ? "다시 · " : ""}${BANNER_TITLE[k]}`}
        </button>
      ))}
    </div>
  );
}

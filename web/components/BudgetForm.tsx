"use client";
// LLM 월 예산 칸 (운영자, 2026-12-01). 저장되면 버튼 글자만 "저장됨". 입력 범위 오류만 칸 아래 짧게.
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function BudgetForm({ limit, max }: { limit: number; max: number }) {
  const router = useRouter();
  const [v, setV] = useState(String(limit));
  const [state, setState] = useState<"" | "busy" | "done" | "fail">("");
  const [err, setErr] = useState("");
  const n = Number(v);
  const bad = v.trim() === "" || !Number.isFinite(n) || n < 0 || n > max;
  return (
    <form className="budget-f" onSubmit={async (e) => {
      e.preventDefault();
      if (bad) return;
      setState("busy"); setErr("");
      const res = await fetch("/api/mod/budget", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usd: n }) }).catch(() => null);
      if (res?.ok) { setState("done"); router.refresh(); }
      else if (res?.status === 400) { setState(""); setErr((await res.json().catch(() => ({}))).error || "범위 밖"); }
      else setState("fail");
    }}>
      <label htmlFor="usd" className="sr">월 상한 (달러)</label>
      <span className="budget-in">$<input id="usd" className="input" inputMode="decimal" value={v} onChange={(e) => { setV(e.target.value); setState(""); setErr(""); }} /></span>
      <button type="submit" className="btn" disabled={bad || state === "busy" || Number(v) === limit && state !== "fail"}>
        {state === "done" ? "저장됨" : state === "fail" ? "다시 저장" : "저장"}
      </button>
      {err && <span className="err" role="alert">{err}</span>}
    </form>
  );
}

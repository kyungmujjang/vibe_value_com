// 평가 결과 "결과 이상함" (2026-11-30, 사용자: 등급 신뢰도 ⑥). 오탐을 모아 규칙을 고치는 데 씀.
// 받는 것: 평가 종류, (주소 평가면) 호스트, 묶음 이름·등급. 코드·파일 이름·주소 경로는 안 받음.
import { NextResponse, type NextRequest } from "next/server";
import { addEvalFeedback } from "@/lib/db";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { readJson, visitor } from "@/lib/visitor";

const PROD = process.env.NODE_ENV === "production";
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
const GRADES = new Set(["S", "A", "B", "C", "F"]);

export async function POST(req: NextRequest) {
  const v = visitor(req);
  if ("error" in v) return fail(v.status, v.error);
  const d = await readJson(req);
  if (!d || (d.mode !== "quick_url" && d.mode !== "quick_code") || !Array.isArray(d.grades)) return fail(400, "잘못된 요청");
  let host: string | null = null;
  if (d.mode === "quick_url") {
    try { host = new URL(String(d.target)).hostname.toLowerCase().slice(0, 255); } catch { return fail(400, "잘못된 요청"); }
  }
  const grades = (d.grades as unknown[]).slice(0, 12).flatMap((g) => {
    const o = g as { key?: unknown; grade?: unknown };
    return typeof o?.key === "string" && /^[a-z_]{1,20}$/.test(o.key) ? [{ key: o.key, grade: typeof o.grade === "string" && GRADES.has(o.grade) ? o.grade : null }] : [];
  });
  if (!allow(`fb:${v.ipHash}`, 3, 60_000)) return fail(429, "잠시 뒤 다시");
  const ok = await bumpLimit(`fb:${v.ipHash}`, 20);
  if (ok === false) return fail(429, "오늘 너무 많음");
  if (ok === null && PROD) return fail(503, "잠시 뒤 다시");
  try {
    await addEvalFeedback({ mode: d.mode, host, grades, reporterKey: `ip:${v.ipHash}` });
  } catch {
    return fail(503, "실패");
  }
  return NextResponse.json({ ok: true });
}

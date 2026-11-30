// 신고: 글·댓글, 사유 5개 중 하나. 같은 사람(IP 해시)·같은 대상은 한 번만 저장. 자동 가림 없음 — 운영자가 reports 표를 보고 처리.
import { NextResponse, type NextRequest } from "next/server";
import { addReport, hideLinkIfReported, targetExists } from "@/lib/db";
import { allow } from "@/lib/guard";
import { bumpLimit } from "@/lib/limit";
import { checkReport } from "@/lib/post";
import { readJson, visitor } from "@/lib/visitor";

const PROD = process.env.NODE_ENV === "production";
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const v = visitor(req);
  if ("error" in v) return fail(v.status, v.error);
  const data = await readJson(req);
  if (!data) return fail(400, "잘못된 요청");
  const r = checkReport(data);
  if (!r.ok) return fail(400, r.error);

  if (!allow(`rp:${v.ipHash}`, 5, 60_000)) return fail(429, "잠시 뒤 다시");
  const ok = await bumpLimit(`rp:${v.ipHash}`, 30);
  if (ok === false) return fail(429, "오늘 신고 너무 많음");
  if (ok === null && PROD) return fail(503, "잠시 뒤 다시");
  try {
    if (!(await targetExists(r.value.target, r.value.targetId))) return fail(404, "없는 글·댓글");
    await addReport({ ...r.value, reporterKey: `ip:${v.ipHash}` });
    if (r.value.target === "post" && r.value.reason === "악성 링크") await hideLinkIfReported(r.value.targetId).catch(() => undefined);
  } catch {
    return fail(503, "실패");
  }
  return NextResponse.json({ ok: true });
}

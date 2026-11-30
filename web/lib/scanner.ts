// 평가 서버(FastAPI, vibel-scanner)의 무료 주소 평가 부르기 — /api/score와 소유 인증이 같이 씀. 서버 전용.
import "server-only";

const SCANNER = process.env.SCANNER_URL || "http://127.0.0.1:8000";
const SCANNER_TOKEN = process.env.SCANNER_TOKEN || "";

export type ScanOut = { ok: true; out: Record<string, unknown> } | { ok: false; status: number; error: string };

export async function scanUrl(url: string): Promise<ScanOut> {
  try {
    const res = await fetch(`${SCANNER}/quick/url`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Scanner-Token": SCANNER_TOKEN },
      body: JSON.stringify({ url }), cache: "no-store", signal: AbortSignal.timeout(20_000),
    });
    const out = await res.json().catch(() => null);
    if (!res.ok || !out) {
      const detail = out && typeof out.detail === "string" ? out.detail.slice(0, 120) : "채점 실패";
      return { ok: false, status: res.status === 400 ? 400 : 502, error: detail };
    }
    return { ok: true, out };
  } catch {
    return { ok: false, status: 504, error: "채점 서버 응답 없음" };
  }
}

// 화면 쪽: 일꾼(worker.ts)에 점검을 맡기고, 제한 시간이 넘으면 끝냄.
import type { Job } from "./worker";
import type { QuickResult } from "./quick";

export const TIME_LIMIT_MS = 8000;

export function runCheck(job: Job): Promise<QuickResult> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const timer = setTimeout(() => { w.terminate(); reject(new Error("점검 시간 초과 (파일을 줄여서 다시)")); }, TIME_LIMIT_MS);
    w.onmessage = (e: MessageEvent<{ ok: boolean; result?: QuickResult; error?: string }>) => {
      clearTimeout(timer); w.terminate();
      if (e.data.ok && e.data.result) resolve(e.data.result); else reject(new Error(e.data.error || "점검 실패"));
    };
    w.onerror = () => { clearTimeout(timer); w.terminate(); reject(new Error("점검 실패")); };
    w.postMessage(job, job.kind === "zip" ? [job.buf] : []);
  });
}

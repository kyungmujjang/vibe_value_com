// 점검을 화면과 따로 돌림 (2026-11-29): 큰 코드·zip이 와도 화면이 멈추지 않게. 시간이 넘으면 부르는 쪽이 이 일꾼을 끝냄.
import { CodeInputError, quickCode, quickProject } from "./quick.ts";
import { fromEntries, fromZip, type Entry } from "./zip.ts";

export type Job =
  | { kind: "paste"; files: [string, string][] }
  | { kind: "zip"; buf: ArrayBuffer }
  | { kind: "folder"; files: { path: string; file: File }[] };

self.onmessage = async (e: MessageEvent<Job>) => {
  const job = e.data;
  try {
    let result;
    if (job.kind === "paste") result = quickCode(job.files);
    else if (job.kind === "zip") result = quickProject(await fromZip(new Uint8Array(job.buf)));
    else {
      const entries: Entry[] = job.files.map(({ path, file }) => ({
        name: path, isDir: false, size: file.size, symlink: false, encrypted: false,
        read: async (limit: number) => new Uint8Array(await file.slice(0, limit).arrayBuffer()),
      }));
      result = quickProject(await fromEntries(entries));
    }
    self.postMessage({ ok: true, result });
  } catch (err) {
    self.postMessage({ ok: false, error: err instanceof CodeInputError ? err.message : "점검 실패" });
  }
};

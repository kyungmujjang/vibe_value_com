// Agent Skills 글의 GitHub 저장소 (2026-12-07 사용자): 순수 함수 (테스트 lib/repo.test.ts).
// 글 목록은 한 줄 그대로, 아랫줄 끝에 "★ 3.1k · MIT". 글 화면엔 저장소 상자(대표 그림 없음, 사용자 결정).

export type RepoInfo = { full_name: string; description: string | null; stars: number; license: string | null };

const PART = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/;

/** github.com/owner/repo 주소 → "owner/repo". 빈 값 = null, 모양이 틀리면 false. 저장소 안 경로(/tree/…)는 무시. */
export function parseRepoUrl(v: unknown): string | null | false {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  if (s.length > 200) return false;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return false; }
  const h = u.hostname.toLowerCase();
  if (h !== "github.com" && h !== "www.github.com") return false;
  const [owner, repo0] = u.pathname.split("/").filter(Boolean);
  const repo = (repo0 || "").replace(/\.git$/i, "");
  if (!owner || !repo || !PART.test(owner) || !PART.test(repo) || repo === "." || repo === "..") return false;
  return `${owner}/${repo}`;
}

/** 3100 → "3.1k", 58000 → "58k", 1250000 → "1.3m" */
export function starsText(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  if (k < 1000) return `${k < 10 ? Math.round(k * 10) / 10 : Math.round(k)}k`;
  const m = n / 1_000_000;
  return `${m < 10 ? Math.round(m * 10) / 10 : Math.round(m)}m`;
}

/** GitHub API 응답 → 저장할 값 (설명은 한 줄 200자, 라이선스는 SPDX 이름만, "NOASSERTION"은 null). */
export function toRepoInfo(j: unknown): RepoInfo | null {
  if (!j || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  if (o.private === true || typeof o.full_name !== "string" || !parseRepoUrl(`https://github.com/${o.full_name}`)) return null;
  const desc = typeof o.description === "string" ? o.description.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) : "";
  const lic = o.license && typeof o.license === "object" ? (o.license as Record<string, unknown>).spdx_id : null;
  const license = typeof lic === "string" && /^[A-Za-z0-9.+-]{1,40}$/.test(lic) && lic !== "NOASSERTION" ? lic : null;
  const stars = typeof o.stargazers_count === "number" && o.stargazers_count >= 0 ? Math.floor(o.stargazers_count) : 0;
  return { full_name: o.full_name, description: desc || null, stars, license };
}

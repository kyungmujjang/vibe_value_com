// GitHub 저장소 정보 받기·저장 (2026-12-07). 서버에서만. 받는 곳은 api.github.com 고정(사용자가 호스트를 못 정함),
// 공개 저장소의 공개 정보만. 토큰(GITHUB_TOKEN, 권한 없음)이 있으면 한 시간 5,000번, 없으면 60번.
import "server-only";
import { toRepoInfo, type RepoInfo } from "./repo.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const TOKEN = process.env.GITHUB_TOKEN || "";

/** "owner/repo" → 정보. 없는 저장소·비공개 = "missing", GitHub에 못 닿음·한도 = "error". */
export async function fetchRepo(fullName: string): Promise<RepoInfo | "missing" | "error"> {
  try {
    const res = await fetch(`https://api.github.com/repos/${fullName}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "vibel", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
      cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(6000),
    });
    if (res.status === 404 || res.status === 451) return "missing";
    if (!res.ok) return "error";
    return toRepoInfo(await res.json()) ?? "missing";
  } catch {
    return "error";
  }
}

const h = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" });

/** 글에 저장소 붙이기 (있으면 바꿈). */
export async function saveRepo(postId: number, r: RepoInfo): Promise<boolean> {
  const res = await fetch(`${URL_}/rest/v1/post_repos?on_conflict=post_id`, {
    method: "POST", headers: { ...h(), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ post_id: postId, ...r, checked_at: new Date().toISOString() }), cache: "no-store",
  });
  return res.ok;
}

export async function removeRepo(postId: number): Promise<boolean> {
  const res = await fetch(`${URL_}/rest/v1/post_repos?post_id=eq.${postId}`, { method: "DELETE", headers: h(), cache: "no-store" });
  return res.ok;
}

/** 매일: 오래 안 본 순으로 n개 별 수·설명·라이선스 다시 받기. 없어진 저장소는 그대로 둠(글쓴이 몫). */
export async function refreshRepos(n: number): Promise<number> {
  const res = await fetch(`${URL_}/rest/v1/post_repos?select=post_id,full_name&order=checked_at.asc&limit=${n}`, { headers: h(), cache: "no-store" });
  if (!res.ok) return 0;
  let done = 0;
  for (const r of (await res.json()) as { post_id: number; full_name: string }[]) {
    const info = await fetchRepo(r.full_name);
    if (info === "error") break; // 한도에 걸리면 내일
    const patch = info === "missing" ? { checked_at: new Date().toISOString() } : { ...info, checked_at: new Date().toISOString() };
    await fetch(`${URL_}/rest/v1/post_repos?post_id=eq.${r.post_id}`, { method: "PATCH", headers: h(), body: JSON.stringify(patch), cache: "no-store" });
    done++;
  }
  return done;
}

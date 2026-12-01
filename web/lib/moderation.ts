// 운영자 신고 처리 (2026-12-01 사용자 결정): 신고 목록 + 숨김·되살리기. 서버 전용, secret 키.
// 숨김 = deleted_at에 시각을 넣음 → DB 읽기 규칙("지운 글 빼고 읽기")으로 목록·글 화면에서 바로 사라짐. 되살리기 = deleted_at 비움.
// 기록은 지우지 않음 (잘못 숨긴 것을 되돌릴 수 있게). 자동 숨김은 여전히 없음 (IP 바꿔 여러 명인 척 가능).
import "server-only";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";
const auth = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${URL_}/rest/v1/${path}`, { headers: auth(), cache: "no-store" });
  if (!res.ok) throw new Error(`읽기 실패 ${res.status}`);
  return (await res.json()) as T;
}

export type Reported = {
  target: "post" | "comment"; id: number; count: number; reasons: Record<string, number>; last: string;
  title: string | null; postId: number | null; hidden: boolean; gone: boolean; // gone = 이미 완전히 지워짐
};

/** 신고 많은 순(같으면 최근 순)으로 대상별 묶음. 최근 1,000건만 봄. */
export async function listReported(): Promise<Reported[]> {
  if (!URL_ || !SECRET) throw new Error("서버 설정 없음");
  const rows = await get<{ target: "post" | "comment"; target_id: number; reason: string; created_at: string }[]>(
    "reports?select=target,target_id,reason,created_at&order=created_at.desc&limit=1000");
  const map = new Map<string, Reported>();
  for (const r of rows) {
    const k = `${r.target}:${r.target_id}`;
    const g = map.get(k) ?? { target: r.target, id: r.target_id, count: 0, reasons: {}, last: r.created_at, title: null, postId: null, hidden: false, gone: true };
    g.count++; g.reasons[r.reason] = (g.reasons[r.reason] ?? 0) + 1;
    if (r.created_at > g.last) g.last = r.created_at;
    map.set(k, g);
  }
  const list = [...map.values()];
  const ids = (t: string) => list.filter((x) => x.target === t).map((x) => x.id).slice(0, 300);
  const pids = ids("post"), cids = ids("comment");
  const posts = pids.length ? await get<{ id: number; title: string; deleted_at: string | null }[]>(`posts?select=id,title,deleted_at&id=in.(${pids.join(",")})`) : [];
  const comments = cids.length ? await get<{ id: number; body: string; post_id: number; deleted_at: string | null }[]>(`comments?select=id,body,post_id,deleted_at&id=in.(${cids.join(",")})`) : [];
  for (const g of list) {
    if (g.target === "post") { const p = posts.find((x) => x.id === g.id); if (p) Object.assign(g, { title: p.title, postId: p.id, hidden: !!p.deleted_at, gone: false }); }
    else { const c = comments.find((x) => x.id === g.id); if (c) Object.assign(g, { title: c.body.slice(0, 80), postId: c.post_id, hidden: !!c.deleted_at, gone: false }); }
  }
  return list.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

/** 숨김(hide=true)·되살리기. 댓글이면 글의 댓글 수도 맞춤. 바뀐 게 있으면 true. */
export async function setHidden(target: "post" | "comment", id: number, hide: boolean): Promise<boolean> {
  if (!URL_ || !SECRET) return false;
  const table = target === "post" ? "posts" : "comments";
  const cond = hide ? "deleted_at=is.null" : "deleted_at=not.is.null";
  const res = await fetch(`${URL_}/rest/v1/${table}?id=eq.${id}&${cond}${target === "comment" ? "&select=post_id" : "&select=id"}`, {
    method: "PATCH", headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ deleted_at: hide ? new Date().toISOString() : null }), cache: "no-store",
  });
  if (!res.ok) return false;
  const rows = (await res.json()) as { post_id?: number }[];
  if (!rows.length) return false;
  if (target === "comment" && rows[0].post_id) {
    const p = await get<{ comment_count: number }[]>(`posts?select=comment_count&id=eq.${rows[0].post_id}`).catch(() => []);
    if (p[0]) {
      await fetch(`${URL_}/rest/v1/posts?id=eq.${rows[0].post_id}`, {
        method: "PATCH", headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ comment_count: Math.max(0, p[0].comment_count + (hide ? -1 : 1)) }), cache: "no-store",
      }).catch(() => undefined);
    }
  }
  return true;
}

// ── LLM 월 예산 (2026-12-01 사용자: "언제든 설정을 바꿀 수 있게") ── 채점 서버(scanner/llm/budget.py DbMonthlyBudget)가 1분마다 다시 읽음
export const BUDGET_MAX = 500;
const monthKst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);

export async function getBudget(): Promise<{ limit: number; spent: number; month: string; updatedAt: string | null } | null> {
  if (!URL_ || !SECRET) return null;
  try {
    const month = monthKst();
    const [b, u] = await Promise.all([
      get<{ monthly_usd: string | number; updated_at: string }[]>("llm_budget?select=monthly_usd,updated_at&id=eq.1"),
      get<{ usd: string | number }[]>(`llm_usage?select=usd&month=eq.${month}`),
    ]);
    return { limit: Number(b[0]?.monthly_usd ?? 0), spent: Number(u[0]?.usd ?? 0), month, updatedAt: b[0]?.updated_at ?? null };
  } catch { return null; }
}

export async function setBudget(usd: number, by: string): Promise<boolean> {
  if (!URL_ || !SECRET || !Number.isFinite(usd) || usd < 0 || usd > BUDGET_MAX) return false;
  const res = await fetch(`${URL_}/rest/v1/llm_budget?on_conflict=id`, {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: 1, monthly_usd: Math.round(usd * 100) / 100, updated_at: new Date().toISOString(), updated_by: by.slice(0, 40) }), cache: "no-store",
  });
  return res.ok;
}

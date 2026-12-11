// Supabase REST 직접 호출 (라이브러리 없이). 서버에서만 import 할 것.
// - 읽기: 공개 키(publishable) + **열 이름을 적어서** (DB가 열 단위로만 읽기를 허용함, select=* 는 401)
// - 쓰기: secret 키 (RLS를 우회하는 관리자 키 → 서버 환경 변수에만, 브라우저 코드에 절대 안 들어감)
import "server-only";
import { bumpLimit } from "./limit";
import { HOT_MIN, cleanNick, cleanQuery } from "./post";
import { maskComment, maskPost, type Viewer } from "./hiddenMask.ts";
import type { RepoInfo } from "./repo.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
const SECRET = process.env.SUPABASE_SECRET_KEY || "";

export const PAGE_SIZE = 30;
export const HEADS = ["자유", "질문", "정보", "협업", "스킬", "규칙", "MCP", "로컬", "공지", "앱"] as const;

/** 점수 카드 = 등급 묶음 (2026-11-29). 묶음 이름·등급 글자만 — 경보 이름·구멍 내용은 저장하지 않음. */
export type Grade = "S" | "A" | "B" | "C" | "F";
export type ScoreCard = { verified: boolean; target_host: string | null; grades: { key: string; name: string; grade: Grade | null }[] };
export type AppInfo = { category: string; tagline: string; url: string | null; icon: string | null; shots: string[]; link_hidden?: boolean; platforms?: string[] | null };
export type PostRow = {
  notice_board?: string | null; // 공지가 걸린 게시판 (없으면 전체글, 2026-12-02)
  author_nick?: string | null; // 탈퇴한 작성자의 닉네임 (2026-12-02, 탈퇴 때 적어 둠)
  id: number; head: string; title: string; views: number; up: number; down: number; comment_count: number; created_at: string;
  author: { nickname: string } | null; card: ScoreCard | null;
  repo?: RepoInfo | null; // Agent Skills 글의 GitHub 저장소 (2026-12-07)
  hidden?: boolean; // 운영자가 숨긴 글 (2026-12-02): 쓴 사람·운영자 말고는 제목이 비어 있음 → "운영자가 숨긴 글입니다"
};
export type PostFull = PostRow & { body: string; app: AppInfo | null; author_id: string; edited_at: string | null; images?: string[] | null };
export type AppRow = Pick<PostRow, "id" | "title" | "up" | "comment_count" | "created_at"> & { app: AppInfo; card: { verified: boolean; target_host: string | null } | null };

/** 주인 인증 표시: 인증했고, 인증한 호스트가 지금 주소와 같을 때만 (주소를 바꾸면 다시 인증). */
export function ownerVerified(app: { url: string | null } | null, card: { verified: boolean; target_host: string | null } | null): boolean {
  if (!app?.url || !card?.verified) return false;
  try { return new URL(app.url).hostname.toLowerCase() === card.target_host; } catch { return false; }
}
export type CommentRow = { id: number; author_id: string | null; anon_nick: string | null; anon_no: number | null; body: string; created_at: string; author: { nickname: string } | null; hidden?: boolean; parent_id?: number | null; author_nick?: string | null; edited_at?: string | null }; // parent_id = 답글이면 원래 댓글 (2026-12-02)

const POST_COLS = "id,head,title,views,up,down,comment_count,created_at,author_nick,notice_board,author:profiles(nickname),card:score_cards(verified,target_host,grades),repo:post_repos(full_name,description,stars,license)";
const APP_COLS = "app:apps(category,tagline,url,icon,shots,link_hidden,platforms)";

export function configured(): boolean {
  return Boolean(URL_ && PUB);
}

async function read<T>(path: string): Promise<T> {
  if (!configured()) throw new Error("DB 설정 없음");
  const res = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: PUB }, cache: "no-store" });
  if (!res.ok) throw new Error(`DB 읽기 실패 ${res.status}`);
  return (await res.json()) as T;
}

/** 숨긴 글·댓글까지 읽기 (secret 키, 2026-12-02). 결과는 반드시 lib/hiddenMask.ts로 가린 뒤에만 내보냄. */
async function readAll<T>(path: string): Promise<T> {
  if (!URL_ || !SECRET) throw new Error("서버 설정 없음");
  const res = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`DB 읽기 실패 ${res.status}`);
  return (await res.json()) as T;
}

async function write(method: "POST" | "PATCH", path: string, body: unknown): Promise<unknown> {
  if (!URL_ || !SECRET) throw new Error("서버 쓰기 설정 없음");
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`DB 쓰기 실패 ${res.status}`); // 응답 본문은 로그·화면에 내보내지 않음
  return res.json();
}

/** 게시판 글 목록. head = 말머리 하나로 거름(게시판), best = 인기글. */
export async function listPosts(opts: { page: number; head?: string; best?: boolean; q?: string; by?: "author"; viewer?: Viewer }): Promise<PostRow[]> {
  const from = (Math.max(1, opts.page) - 1) * PAGE_SIZE;
  let filter = "";
  const order = opts.best ? "hot.desc,created_at.desc" : "created_at.desc"; // 인기글은 점수 높은 순
  if (opts.best) filter = `&hot=gte.${HOT_MIN}`; // 추천 + 조회수÷20 (2026-12-02)
  else if (opts.head && (HEADS as readonly string[]).includes(opts.head)) filter = `&head=eq.${opts.head}`;
  if (opts.by === "author") {
    // 작성자 검색 (2026-12-01): 닉네임 일부. 탈퇴한 작성자 글은 안 나옴(이어 붙일 닉네임 없음). _는 LIKE 와일드카드라 \_로
    const nick = cleanNick(opts.q);
    if (!nick) return [];
    const cols = POST_COLS.replace("author:profiles(nickname)", "author:profiles!inner(nickname)");
    const like = encodeURIComponent(`*${nick.replace(/_/g, "\\_")}*`);
    return read<PostRow[]>(`posts?select=${cols}${encodeURI(filter)}&author.nickname=ilike.${like}&order=${order}&offset=${from}&limit=${PAGE_SIZE}`);
  }
  const q = cleanQuery(opts.q);
  if (q) { // 검색은 숨긴 글을 빼고 (숨긴 글 내용으로 찾아지면 안 됨)
    const search = `&or=${encodeURIComponent(`(title.ilike.*${q}*,body.ilike.*${q}*)`)}`;
    return read<PostRow[]>(`posts?select=${POST_COLS}${encodeURI(filter)}${search}&order=${order}&offset=${from}&limit=${PAGE_SIZE}`);
  }
  // 목록은 숨긴 글도 자리 표시로 (2026-12-02 사용자: "운영자가 숨긴 글입니다", 누를 수 없음 — 쓴 사람·운영자는 제목이 보임)
  const rows = await readAll<(PostRow & { deleted_at: string | null; author_id: string | null })[]>(
    `posts?select=${POST_COLS},author_id,deleted_at${encodeURI(filter)}&order=${order}&offset=${from}&limit=${PAGE_SIZE}`);
  return rows.map((r) => { const { author_id: _a, ...m } = maskPost(r, opts.viewer ?? {}); void _a; return m; });
}

/** 사이트맵용 (2026-12-07): 공개 글 번호·고친 때만. 공개 키로 읽어 숨긴 글은 빠짐(읽기 규칙). 최신 5,000개. */
export async function listSitemapPosts(): Promise<{ id: number; created_at: string; edited_at: string | null }[]> {
  return read(`posts?select=id,created_at,edited_at&order=created_at.desc&limit=5000`);
}

/** 내 글 (2026-12-01, 내 정보 화면): 내가 쓴 글·프로젝트 최신순. 숨겨진 글은 안 나옴(읽기 규칙). id는 로그인한 본인 것만 넘김. */
export async function listMyPosts(authorId: string, page: number, q0?: string): Promise<PostRow[]> {
  if (!/^[0-9a-f-]{36}$/.test(authorId)) return [];
  const from = (Math.max(1, page) - 1) * PAGE_SIZE;
  const q = cleanQuery(q0); // 내 글 검색 (2026-12-01): 제목·내용, 게시판 검색과 같은 글자 거르기
  const search = q ? `&or=${encodeURIComponent(`(title.ilike.*${q}*,body.ilike.*${q}*)`)}` : "";
  // 운영자가 숨긴 내 글도 "숨김" 표시와 함께 (2026-12-02). 검색할 때도 내 글이라 숨긴 것 포함
  const rows = await readAll<(PostRow & { deleted_at: string | null; author_id: string })[]>(
    `posts?select=${POST_COLS},author_id,deleted_at&author_id=eq.${authorId}${search}&order=created_at.desc&offset=${from}&limit=${PAGE_SIZE}`);
  return rows.map((r) => { const { author_id: _a, ...m } = maskPost(r, { id: authorId }); void _a; return m; });
}

export type MyCommentRow = { id: number; post_id: number; body: string; created_at: string; post: { title: string } | null };

/** 내 댓글 (2026-12-01, 왼쪽 목록 "내 게시물 → 댓글"): 최신순. 숨겨진 글에 단 댓글은 글 제목 없이(post = null). */
export async function listMyComments(authorId: string, page: number, q0?: string): Promise<MyCommentRow[]> {
  if (!/^[0-9a-f-]{36}$/.test(authorId)) return [];
  const from = (Math.max(1, page) - 1) * PAGE_SIZE;
  const q = cleanQuery(q0); // 내 댓글 검색: 댓글 본문
  const search = q ? `&body=ilike.${encodeURIComponent(`*${q}*`)}` : "";
  return read<MyCommentRow[]>(`comments?select=id,post_id,body,created_at,post:posts(title)&author_id=eq.${authorId}${search}&order=created_at.desc&offset=${from}&limit=${PAGE_SIZE}`);
}

/** 전체글 맨 위에 고정할 최근 공지 (2026-11-29, 네이버 카페처럼). */
/** 게시판 맨 위 공지 (2026-12-02 사용자: 게시판마다 공지). board = 말머리 값(자유·…·앱), null = 전체글에 거는 공지. */
export async function listNotices(board: string | null, limit = 3): Promise<PostRow[]> {
  const where = board ? `notice_board=eq.${encodeURIComponent(board)}` : "notice_board=is.null";
  return read<PostRow[]>(`posts?select=${POST_COLS}&head=eq.${encodeURIComponent("공지")}&${where}&order=created_at.desc&limit=${limit}`);
}

export async function getPost(id: number): Promise<PostFull | null> {
  const rows = await read<PostFull[]>(`posts?select=${POST_COLS},body,author_id,edited_at,images,${APP_COLS}&id=eq.${id}&limit=1`);
  return rows[0] ?? null;
}

/** 글 화면 (2026-12-02): 숨긴 글도 읽되 쓴 사람·운영자가 아니면 제목·본문·사진을 비움(hidden=true). */
export async function getPostFor(id: number, viewer: Viewer): Promise<(PostFull & { hidden: boolean }) | null> {
  const rows = await readAll<(PostFull & { deleted_at: string | null })[]>(`posts?select=${POST_COLS},body,author_id,edited_at,images,deleted_at,${APP_COLS}&id=eq.${id}&limit=1`);
  if (!rows[0]) return null;
  const m = maskPost(rows[0], viewer);
  return m.hidden && !m.title ? { ...m, app: null } : m;
}

/** 글 화면 댓글 (2026-12-02): 숨긴 댓글도 자리 표시로 — 쓴 회원·운영자만 내용. */
export async function listCommentsFor(postId: number, viewer: Viewer): Promise<CommentRow[]> {
  const rows = await readAll<(CommentRow & { deleted_at: string | null })[]>(
    `comments?select=id,author_id,anon_nick,anon_no,body,created_at,edited_at,deleted_at,parent_id,author_nick,author:profiles(nickname)&post_id=eq.${postId}&order=created_at.asc&limit=500`);
  return rows.map((c) => maskComment(c, viewer));
}

export const APPS_PAGE = 24;

/** 앱 게시판 목록 (카테고리로 거름). 카테고리 값은 부르는 쪽에서 CATEGORIES로 확인한 것만. */
export async function listApps(opts: { page: number; category?: string; sort?: "new" | "best" }): Promise<AppRow[]> {
  const from = (Math.max(1, opts.page) - 1) * APPS_PAGE;
  const cat = opts.category ? `&app.category=eq.${encodeURIComponent(opts.category)}` : "";
  const order = opts.sort === "best" ? "up.desc,created_at.desc" : "created_at.desc";
  return read<AppRow[]>(
    `posts?select=id,title,up,comment_count,created_at,app:apps!inner(category,tagline,url,icon,shots,platforms),card:score_cards(verified,target_host)&head=eq.${encodeURIComponent("앱")}${cat}&order=${order}&offset=${from}&limit=${APPS_PAGE}`,
  );
}

export async function listComments(postId: number): Promise<CommentRow[]> {
  return read<CommentRow[]>(
    `comments?select=id,author_id,anon_nick,anon_no,body,created_at,author:profiles(nickname)&post_id=eq.${postId}&order=created_at.asc&limit=500`,
  );
}

// ── 쓰기 (서버 전용) ──
export async function recentCommentCount(ipHash: string, sinceIso: string): Promise<number> {
  if (!URL_ || !SECRET) throw new Error("서버 쓰기 설정 없음");
  const res = await fetch(
    `${URL_}/rest/v1/comments?select=id&ip_hash=eq.${ipHash}&created_at=gte.${encodeURIComponent(sinceIso)}`,
    { headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, Prefer: "count=exact", Range: "0-0" }, cache: "no-store" },
  );
  const range = res.headers.get("content-range") || "";
  return Number(range.split("/")[1] || 0);
}

export async function insertAnonComment(c: { postId: number; nick: string; pwHash: string; ipHash: string; body: string; parentId?: number | null }) {
  await write("POST", "comments", {
    post_id: c.postId, anon_nick: c.nick, anon_pw_hash: c.pwHash, ip_hash: c.ipHash, body: c.body, ...(c.parentId ? { parent_id: c.parentId } : {}),
  });
  const post = await read<{ comment_count: number }[]>(`posts?select=comment_count&id=eq.${c.postId}`);
  if (post[0]) await write("PATCH", `posts?id=eq.${c.postId}`, { comment_count: post[0].comment_count + 1 });
}

/** 회원 댓글 (2026-11-30): 닉네임은 profiles에서, 비밀번호·IP 해시 없음. */
export async function insertMemberComment(c: { postId: number; authorId: string; body: string; parentId?: number | null }) {
  await write("POST", "comments", { post_id: c.postId, author_id: c.authorId, body: c.body, ...(c.parentId ? { parent_id: c.parentId } : {}) });
  const post = await read<{ comment_count: number }[]>(`posts?select=comment_count&id=eq.${c.postId}`);
  if (post[0]) await write("PATCH", `posts?id=eq.${c.postId}`, { comment_count: post[0].comment_count + 1 });
}

// ── 비회원 댓글 수정·삭제 (서버 전용, secret 키) ──
async function adminFetch(method: string, path: string, body?: unknown): Promise<Response> {
  if (!URL_ || !SECRET) throw new Error("서버 쓰기 설정 없음");
  return fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
}

export type AnonCommentAuth = { id: number; post_id: number; author_id: string | null; anon_pw_hash: string | null };

export async function getCommentAuth(id: number): Promise<AnonCommentAuth | null> {
  const res = await adminFetch("GET", `comments?select=id,post_id,author_id,anon_pw_hash&id=eq.${id}&deleted_at=is.null&limit=1`);
  if (!res.ok) throw new Error(`DB 읽기 실패 ${res.status}`);
  const rows = (await res.json()) as AnonCommentAuth[];
  return rows[0] ?? null;
}

/** 답글을 달 댓글 (2026-12-02): 같은 글의 안 지운 댓글만. 답글에 답하면 그 답글의 원래 댓글로 (한 단계만). 없으면 null. */
export async function replyParent(id: number, postId: number): Promise<number | null> {
  const res = await adminFetch("GET", `comments?select=id,post_id,parent_id&id=eq.${id}&deleted_at=is.null&limit=1`);
  if (!res.ok) throw new Error(`DB 읽기 실패 ${res.status}`);
  const c = ((await res.json()) as { id: number; post_id: number; parent_id: number | null }[])[0];
  if (!c || c.post_id !== postId) return null;
  return c.parent_id ?? c.id;
}

export async function updateCommentBody(id: number, body: string): Promise<void> {
  const res = await adminFetch("PATCH", `comments?id=eq.${id}&deleted_at=is.null`, { body, edited_at: new Date().toISOString() }); // 고친 시각 (2026-12-02)
  if (!res.ok) throw new Error(`DB 쓰기 실패 ${res.status}`);
}

/** 완전 삭제: 닉네임·비밀번호 해시·IP 해시까지 같이 사라짐 (처리방침 2번 "댓글이 지워질 때까지"). */
export async function deleteComment(id: number, postId: number): Promise<void> {
  const res = await adminFetch("DELETE", `comments?id=eq.${id}`);
  if (!res.ok) throw new Error(`DB 쓰기 실패 ${res.status}`);
  const post = await read<{ comment_count: number }[]>(`posts?select=comment_count&id=eq.${postId}`);
  if (post[0]) await write("PATCH", `posts?id=eq.${postId}`, { comment_count: Math.max(0, post[0].comment_count - 1) });
}

// ── 추천·신고 (서버 전용, secret 키) ──
export type VoteResult = "added" | "removed" | "switched" | "dup" | "nopost";

/** 처음 누름 → added, 같은 쪽 다시 → removed(취소), 반대쪽 → switched. */
export async function castVote(postId: number, voterKey: string, kind: 1 | -1): Promise<VoteResult> {
  const res = await adminFetch("POST", "rpc/cast_vote", { p_post: postId, p_voter: voterKey.slice(0, 128), p_kind: kind });
  if (!res.ok) throw new Error(`DB 쓰기 실패 ${res.status}`);
  const r = await res.json();
  if (r === "ok") return "added"; // 옛 함수(취소 없는 판)가 남아 있을 때
  if (r === "added" || r === "removed" || r === "switched" || r === "dup" || r === "nopost") return r;
  throw new Error("DB 응답 이상");
}

/** 이 사람(투표 열쇠)이 이 글에 누른 쪽: 1·-1, 안 눌렀으면 0. 실패해도 0 (화면 표시용). */
export async function getMyVote(postId: number, voterKey: string): Promise<0 | 1 | -1> {
  try {
    const res = await adminFetch("GET", `votes?select=kind&post_id=eq.${postId}&voter_key=eq.${encodeURIComponent(voterKey.slice(0, 128))}&limit=1`);
    if (!res.ok) return 0;
    const rows = (await res.json()) as { kind: number }[];
    return rows[0]?.kind === 1 ? 1 : rows[0]?.kind === -1 ? -1 : 0;
  } catch {
    return 0;
  }
}

export async function targetExists(target: "post" | "comment", id: number): Promise<boolean> {
  const table = target === "post" ? "posts" : "comments";
  const rows = await read<{ id: number }[]>(`${table}?select=id&id=eq.${id}&limit=1`);
  return rows.length > 0;
}

/** 신고 저장. 같은 사람·같은 대상은 한 번만(겹치면 조용히 무시). 90일 지난 신고는 지움. */
export async function addReport(r: { target: "post" | "comment"; targetId: number; reason: string; reporterKey: string }): Promise<void> {
  if (!URL_ || !SECRET) throw new Error("서버 쓰기 설정 없음");
  const res = await fetch(`${URL_}/rest/v1/reports?on_conflict=target,target_id,reporter_key`, {
    method: "POST",
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ target: r.target, target_id: r.targetId, reason: r.reason, reporter_key: r.reporterKey.slice(0, 128) }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`DB 쓰기 실패 ${res.status}`);
  const old = new Date(Date.now() - 90 * 86400_000).toISOString();
  await adminFetch("DELETE", `reports?created_at=lt.${encodeURIComponent(old)}`).catch(() => undefined);
}

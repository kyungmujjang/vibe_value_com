// 글 입력 검사 (순수 함수). [점수] 말머리는 점수 카드와 주인 인증이 필요해 일반 글쓰기에서 못 고름.
/** 인기글 기준 = 추천 이만큼 이상. 바나나가 반쯤 까지는 기준도 같음. */
export const BEST_MIN_UP = 10;
/** 인기글 점수 (2026-12-02 사용자: 조회수도 섞기) = 추천 + 조회수 ÷ 20. 10점 이상이 인기글, 점수 높은 순.
 *  DB에선 posts.hot(만들어진 칸, 같은 식)으로 거르고 정렬함 — 식을 바꾸면 schema.sql의 hot 칸도 같이. */
export const HOT_MIN = 10;
export const VIEWS_PER_UP = 20;
export const hotScore = (up: number, views: number) => up + views / VIEWS_PER_UP;
export const WRITE_HEADS = ["자유", "질문", "정보", "협업", "스킬", "규칙", "MCP", "로컬"] as const; // 2026-12-01 잡담 → 자유, 자랑·도구 후기 게시판 없앰(후기는 정보·팁으로) // 스킬 = AI 코딩 도구 스킬·규칙 파일 공유 (2026-11-30)
export const NOTICE = "공지"; // 운영자(ADMIN_NICKNAMES)만
/** 게시판별 공지 (2026-12-02 사용자): 공지를 어느 게시판 맨 위에 걸지. 없음(null) = 전체글. 공지 게시판엔 모든 공지가 모임. */
export const NOTICE_TARGETS = ["자유", "질문", "정보", "협업", "스킬", "규칙", "MCP", "로컬", "앱"] as const;
/** GitHub 저장소 칸이 있는 게시판 (2026-12-08 사용자: AI 코딩 도구 묶음 셋 모두). */
export const REPO_HEADS = ["스킬", "규칙", "MCP", "로컬"] as const; // 로컬 LLM도 (2026-12-11, Ollama·llama.cpp 등 GitHub 저장소)
export const hasRepo = (h: string) => (REPO_HEADS as readonly string[]).includes(h);

// 수정 (2026-12-02 사용자): 글·프로젝트 글·댓글 모두 언제든 고칠 수 있음 (예전 "올린 뒤 5분 안" 제한 없앰). 고친 글엔 "수정됨".
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g; // 줄바꿈(\n)은 남김

export function validatePost(input: { head?: unknown; title?: unknown; body?: unknown; noticeBoard?: unknown }, opts: { admin?: boolean } = {}):
  { ok: true; value: { head: string; title: string; body: string; noticeBoard: string | null } } | { ok: false; error: string } {
  const head = typeof input.head === "string" ? input.head : "";
  const heads: readonly string[] = opts.admin ? [...WRITE_HEADS, NOTICE] : WRITE_HEADS;
  if (!heads.includes(head)) return { ok: false, error: "말머리 선택" };
  const title = typeof input.title === "string" ? input.title.replace(CONTROL, "").replace(/\s+/g, " ").trim() : "";
  const body = typeof input.body === "string" ? input.body.replace(CONTROL, "").replace(/\r\n/g, "\n").trim() : "";
  if (!title) return { ok: false, error: "제목 없음" };
  if ([...title].length > 80) return { ok: false, error: "제목은 80자까지" };
  if (!body) return { ok: false, error: "내용 없음" };
  if ([...body].length > 10000) return { ok: false, error: "내용은 1만 자까지" };
  // 공지가 걸릴 게시판 (공지 글만, 모르는 값은 거절)
  const nb = head === NOTICE && typeof input.noticeBoard === "string" && input.noticeBoard ? input.noticeBoard : null;
  if (nb && !(NOTICE_TARGETS as readonly string[]).includes(nb)) return { ok: false, error: "공지 게시판 선택" };
  return { ok: true, value: { head, title, body, noticeBoard: nb } };
}

/** 검색어: DB 질의 문법 글자(`*,().:"\\` 등)를 빼고 30자까지. 남는 게 없으면 "". */
export function cleanQuery(q: unknown): string {
  if (typeof q !== "string") return "";
  return q.replace(/[*,().:"'\\%_<>[\]{}|;&=!?#\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 30);
}

/** 작성자 검색어 (2026-12-01): 닉네임 글자(한글·영문·숫자·_)만, 12자까지. */
export function cleanNick(q: unknown): string {
  if (typeof q !== "string") return "";
  return q.replace(/[^가-힣a-zA-Z0-9_]/g, "").slice(0, 12);
}

export const REPORT_REASONS = ["스팸·광고", "욕설·혐오", "개인정보·비밀 키", "남의 앱 점수", "사칭", "악성 링크", "기타"] as const;
export type ReportTarget = "post" | "comment";

export function checkReport(d: { target?: unknown; targetId?: unknown; reason?: unknown }):
  { ok: true; value: { target: ReportTarget; targetId: number; reason: string } } | { ok: false; error: string } {
  const target = d.target === "post" || d.target === "comment" ? d.target : null;
  const targetId = Number(d.targetId);
  if (!target || !Number.isSafeInteger(targetId) || targetId <= 0) return { ok: false, error: "잘못된 대상" };
  if (typeof d.reason !== "string" || !(REPORT_REASONS as readonly string[]).includes(d.reason)) return { ok: false, error: "사유 선택" };
  return { ok: true, value: { target, targetId, reason: d.reason } };
}

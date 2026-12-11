// 게시판 목록 (2026-11-29, 사용자: 네이버 카페 PC판처럼 왼쪽에 게시판을 주르륵, 전체글이 맨 위).
// head = 글의 말머리(DB posts.head). href가 있으면 다른 화면으로 가는 칸.
export type Board = { key: string; label: string; head?: string; best?: true; href?: string };

/** 말머리 화면 이름 (DB 값 "앱"은 그대로, 화면엔 "프로젝트" — 2026-11-30 사용자: "앱"은 모바일만 같음). */
// 말머리 화면 이름 = 게시판 이름과 같게 (2026-12-02 사용자: "스킬"·"정보"처럼 게시판 이름과 다르던 것 맞춤). 옛 "점수"는 "성적표"
// 2026-12-07 사용자: 게시판 이름 "프로젝트" → "쇼케이스" (DB 값 "앱"·주소 /apps 그대로)
export const APPS_BOARD = "쇼케이스";
const HEAD_LABEL: Record<string, string> = { 앱: APPS_BOARD, 정보: "정보·팁", 협업: "협업·구인", 스킬: "Agent Skills", 규칙: "규칙·프롬프트", 로컬: "로컬 LLM", 점수: "성적표" };
export const headLabel = (h: string) => HEAD_LABEL[h] ?? h;
/** 공지가 걸린 게시판의 화면 이름 (2026-12-02): 말머리 값 → 왼쪽 목록 이름 (정보 → 정보·팁 등). */
export function noticeBoardLabel(head: string): string {
  if (head === "앱") return APPS_BOARD;
  return BOARD_GROUPS.flatMap((g) => g.boards).find((b) => b.head === head)?.label ?? head;
}
export type BoardGroup = { title: string | null; boards: Board[]; outside?: true }; // outside = 바깥 사이트 소식 (모양을 따로, 2026-12-01)

export const BOARD_GROUPS: BoardGroup[] = [
  { title: null, boards: [
    { key: "all", label: "전체글" },
    { key: "best", label: "인기글", best: true },
    { key: "notice", label: "공지", head: "공지" },
  ] },
  { title: "이야기", boards: [
    { key: "free", label: "자유", head: "자유" },
    { key: "question", label: "질문", head: "질문" },
    { key: "tip", label: "정보·팁", head: "정보" },
    { key: "team", label: "협업·구인", head: "협업" },
  ] },
  { title: "결과물", boards: [
    { key: "apps", label: APPS_BOARD, href: "/apps" },
  ] },
  // AI 코딩 도구 묶음 (2026-12-08 사용자 A안): Agent Skills·규칙·프롬프트(Cursor 규칙·CLAUDE.md·AGENTS.md)·MCP. 셋 다 GitHub 저장소 칸
  { title: "AI 코딩 도구", boards: [
    { key: "skill", label: "Agent Skills", head: "스킬" }, // DB 말머리는 그대로 스킬 (2026-12-01 이름 "스킬 공유" → "Agent Skills")
    { key: "rules", label: "규칙·프롬프트", head: "규칙" },
    { key: "mcp", label: "MCP", head: "MCP" },
    { key: "local", label: "로컬 LLM", head: "로컬" }, // Ollama·LM Studio·모델 후기 (2026-12-11 사용자, 게시만 — 사이트에서 돌리지 않음)
  ] },
  { title: "바깥 소식", outside: true, boards: [
    { key: "news", label: "AI 뉴스", href: "/news" }, // AI타임스·긱뉴스 RSS 제목·링크만 (2026-12-01 사용자 결정)
  ] },
  { title: "성적표", boards: [
    { key: "check", label: "내 코드·사이트 성적표", href: "/score" },
  ] },
];

/** 회원에게만 맨 아래에 (2026-12-01 사용자): 내가 쓴 글·댓글 모아 보기 (`/mine`). */
export const MINE_GROUP: BoardGroup = { title: "내 게시물", boards: [
  { key: "mine-posts", label: "글", href: "/mine" },
  { key: "mine-comments", label: "댓글", href: "/mine?t=comments" },
] };

export const BOARDS: Board[] = BOARD_GROUPS.flatMap((g) => g.boards);
const OLD_TABS: Record<string, string> = { question: "question", best: "best", score: "all" }; // 예전 ?tab= 주소

/** ?b= (예전 ?tab=) → 게시판. 목록에 없거나 다른 화면으로 가는 칸이면 전체글. */
export function boardOf(b?: string, tab?: string): Board {
  const key = b ?? (tab ? OLD_TABS[tab] : undefined);
  const found = BOARDS.find((x) => x.key === key && !x.href);
  return found ?? BOARDS[0];
}

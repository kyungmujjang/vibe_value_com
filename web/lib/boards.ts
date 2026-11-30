// 게시판 목록 (2026-11-29, 사용자: 네이버 카페 PC판처럼 왼쪽에 게시판을 주르륵, 전체글이 맨 위).
// head = 글의 말머리(DB posts.head). href가 있으면 다른 화면으로 가는 칸.
export type Board = { key: string; label: string; head?: string; best?: true; href?: string };

/** 말머리 화면 이름 (DB 값 "앱"은 그대로, 화면엔 "프로젝트" — 2026-11-30 사용자: "앱"은 모바일만 같음). */
export const headLabel = (h: string) => (h === "앱" ? "프로젝트" : h);
export type BoardGroup = { title: string | null; boards: Board[] };

export const BOARD_GROUPS: BoardGroup[] = [
  { title: null, boards: [
    { key: "all", label: "전체글" },
    { key: "best", label: "인기글", best: true },
    { key: "notice", label: "공지", head: "공지" },
  ] },
  { title: "이야기", boards: [
    { key: "free", label: "잡담", head: "잡담" },
    { key: "question", label: "질문", head: "질문" },
    { key: "tip", label: "정보·팁", head: "정보" },
    { key: "review", label: "도구 후기", head: "후기" },
    { key: "team", label: "협업·구인", head: "협업" },
  ] },
  { title: "결과물", boards: [
    { key: "apps", label: "프로젝트", href: "/apps" },
    { key: "show", label: "자랑", head: "자랑" },
    { key: "skill", label: "스킬 공유", head: "스킬" }, // Claude 스킬·Cursor 규칙 같은 AI 코딩 도구 설정 공유 (2026-11-30)
  ] },
  { title: "성적표", boards: [
    { key: "check", label: "내 코드·사이트 성적표", href: "/score" },
  ] },
];

export const BOARDS: Board[] = BOARD_GROUPS.flatMap((g) => g.boards);
const OLD_TABS: Record<string, string> = { question: "question", best: "best", score: "all" }; // 예전 ?tab= 주소

/** ?b= (예전 ?tab=) → 게시판. 목록에 없거나 다른 화면으로 가는 칸이면 전체글. */
export function boardOf(b?: string, tab?: string): Board {
  const key = b ?? (tab ? OLD_TABS[tab] : undefined);
  const found = BOARDS.find((x) => x.key === key && !x.href);
  return found ?? BOARDS[0];
}

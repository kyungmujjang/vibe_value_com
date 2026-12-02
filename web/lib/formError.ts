// 화면 규칙 (2026-12-02 사용자 "꼭 필요한 것만"): 글로 보이는 오류는 사용자가 입력을 고치거나 알아야 하는 것만.
// 400·413(입력·크기) + 429 중 횟수 한도(1분에 1개·하루 n개 등). 나머지(서버 오류·"잠시 뒤 다시"·권한)는 글 없이 단추가 "다시 …".
export function showError(status: number | undefined, error: unknown): string {
  if (typeof error !== "string" || !error || status === undefined) return "";
  if (status === 400 || status === 413) return error === "잘못된 요청" ? "" : error;
  if (status === 429 && error !== "잠시 뒤 다시") return error;
  return "";
}

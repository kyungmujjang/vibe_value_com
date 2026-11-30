// 성적표 첫 화면 사진 → "프로젝트에 올리기" 글쓰기의 사진 칸으로 넘김 (2026-12-01 사용자 결정).
// 이 기기 브라우저의 탭 저장소(sessionStorage)에만 잠깐 두고, 글쓰기 화면이 한 번 꺼내 가면 지움. 서버로는 사용자가 "올리기"를 눌러야만 감.
const KEY = "vibel-shot";

export async function stashShot(blob: Blob): Promise<void> {
  const data = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(blob); });
  try { sessionStorage.setItem(KEY, data); } catch { /* 저장소를 못 쓰면 사진만 안 넘어감 */ }
}

export async function takeShot(): Promise<Blob | null> {
  let data: string | null = null;
  try { data = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { return null; }
  if (!data || !data.startsWith("data:image/jpeg;base64,")) return null;
  try { return await (await fetch(data)).blob(); } catch { return null; }
}

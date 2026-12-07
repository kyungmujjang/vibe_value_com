// 앱 게시판 입력 검사 (순수 함수, 테스트 lib/app.test.ts). 2026-11-29.
// 앱 하나 = 글(posts, 말머리 '앱') + 앱 정보(apps). 이름은 글 제목, 설명은 글 본문.

export const CATEGORIES = ["게임", "금융", "생산성", "자동화", "교육", "건강", "생활", "쇼핑", "AI", "개발 도구", "기타"] as const;
export type Category = (typeof CATEGORIES)[number];
// 2026-12-01 사용자 결정: "자동화"(매크로·크롤러·봇·시트 자동화) 추가, 사진 필수 풀림(화면 없는 스크립트도 올리게)

// 플랫폼 태그 (2026-12-07 사용자: iOS 전용인지 웹인지 보이게, 표시만·거르기 없음). 여러 개, 선택. DB apps.platforms
export const PLATFORMS = ["웹", "iOS", "Android", "Windows", "Mac", "크롬 확장", "봇", "기타"] as const;
export type Platform = (typeof PLATFORMS)[number];

/** 주소로 짐작 (올리는 사람이 바꿀 수 있음): 앱스토어 → iOS, 구글 플레이·원스토어 → Android, 크롬 웹 스토어 → 크롬 확장, 그 밖 https → 웹. */
export function guessPlatforms(url: string): Platform[] {
  let h = "";
  try { h = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`).hostname.toLowerCase(); } catch { return []; }
  if (!h.includes(".")) return [];
  if (h === "apps.apple.com" || h === "itunes.apple.com" || h === "testflight.apple.com") return ["iOS"];
  if (h === "play.google.com" || h.endsWith("onestore.co.kr") || h === "onesto.re") return ["Android"];
  if (h === "chromewebstore.google.com" || h === "chrome.google.com") return ["크롬 확장"];
  if (h === "microsoft.com" || h === "apps.microsoft.com") return ["Windows"];
  return ["웹"];
}

/** 허용된 값만, 겹침 없이, 정해진 순서로. */
export function cleanPlatforms(v: unknown): Platform[] {
  let list: unknown = v;
  if (typeof v === "string") { try { list = JSON.parse(v); } catch { list = []; } }
  if (!Array.isArray(list)) return [];
  return PLATFORMS.filter((p) => list.includes(p));
}

export const APP_LIMITS = {
  name: 30,
  tagline: 60,
  body: 3000,
  url: 200,
  shots: 5,
  /** 브라우저가 줄여서 보낸 뒤의 한 장 크기 (서버가 다시 저장하기 전) */
  fileBytes: 1_500_000,
  /** 요청 전체 (Vercel 함수 본문 상한 4.5MB 아래) */
  requestBytes: 4_000_000,
  perDay: 3,
} as const;

const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g;
const oneLine = (v: unknown) => (typeof v === "string" ? v.replace(CONTROL, "").replace(/\s+/g, " ").trim() : "");

// 직접 만듦/소개 고르기는 없앰 (2026-11-30 사용자: "직접 만듦 대신 소유 인증으로"). 누구 것이든 올릴 수 있고,
// 만든 사람이라는 표시는 주인 인증(lib/ownership.ts)을 통과해야만 붙음. DB apps.maker 열은 남겨 두되 안 씀.
export type AppInput = { name: string; tagline: string; category: Category; url: string | null; body: string; platforms: Platform[] };

/** https 주소만, 사이트 안 계정·비밀번호 붙은 주소·내부망 이름은 거절. */
export function cleanAppUrl(v: unknown): string | null | false {
  const s = oneLine(v);
  if (!s) return null;
  if (s.length > APP_LIMITS.url) return false;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h === "localhost" || /^[\d.]+$/.test(h) || h.includes(":") || /\.(local|internal|lan)$/.test(h)) return false;
  return u.toString();
}

export function validateApp(d: Record<string, unknown>): { ok: true; value: AppInput } | { ok: false; error: string } {
  const name = oneLine(d.name);
  const tagline = oneLine(d.tagline);
  const body = typeof d.body === "string" ? d.body.replace(CONTROL, "").replace(/\r\n/g, "\n").trim() : "";
  const category = typeof d.category === "string" && (CATEGORIES as readonly string[]).includes(d.category) ? (d.category as Category) : null;
  if (!name) return { ok: false, error: "이름 없음" };
  if ([...name].length > APP_LIMITS.name) return { ok: false, error: `이름은 ${APP_LIMITS.name}자까지` };
  if (!tagline) return { ok: false, error: "한 줄 소개 없음" };
  if ([...tagline].length > APP_LIMITS.tagline) return { ok: false, error: `한 줄 소개는 ${APP_LIMITS.tagline}자까지` };
  if (!category) return { ok: false, error: "카테고리 선택" };
  if (!body) return { ok: false, error: "설명 없음" };
  if ([...body].length > APP_LIMITS.body) return { ok: false, error: `설명은 ${APP_LIMITS.body}자까지` };
  const url = cleanAppUrl(d.url);
  if (url === false) return { ok: false, error: "https 주소만" };
  return { ok: true, value: { name, tagline, category, url, body, platforms: cleanPlatforms(d.platforms) } };
}

/** 저장소 경로 → 공개 주소. 경로 모양이 아니면 null (DB에서 온 값도 한 번 더 확인). */
export function imageUrl(base: string, path: string | null | undefined): string | null {
  if (!path || !/^[a-z0-9/-]{1,80}\.webp$/.test(path)) return null;
  return `${base}/storage/v1/object/public/app-images/${path}`;
}

/** 그림 파일 첫 바이트로 형식 확인 (이름·Content-Type은 믿지 않음). PNG·JPEG·WebP만. */
export function sniffImage(b: Uint8Array): "png" | "jpeg" | "webp" | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

// 앱 게시판 입력 검사 (순수 함수, 테스트 lib/app.test.ts). 2026-11-29.
// 앱 하나 = 글(posts, 말머리 '앱') + 앱 정보(apps). 이름은 글 제목, 설명은 글 본문.

export const CATEGORIES = ["게임", "금융", "생산성", "교육", "건강", "생활", "쇼핑", "AI", "개발 도구", "기타"] as const;
export type Category = (typeof CATEGORIES)[number];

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

/** 직접 만듦 / 남의 앱 소개 (2026-11-29 사용자 결정: 소개도 허용, 표시 필수, 등급은 안 붙음). */
export const MAKERS = { self: "직접 만듦", intro: "소개" } as const;
export type Maker = keyof typeof MAKERS;
export type AppInput = { name: string; tagline: string; category: Category; url: string | null; body: string; maker: Maker };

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
  if (!name) return { ok: false, error: "앱 이름 없음" };
  if ([...name].length > APP_LIMITS.name) return { ok: false, error: `앱 이름은 ${APP_LIMITS.name}자까지` };
  if (!tagline) return { ok: false, error: "한 줄 소개 없음" };
  if ([...tagline].length > APP_LIMITS.tagline) return { ok: false, error: `한 줄 소개는 ${APP_LIMITS.tagline}자까지` };
  if (!category) return { ok: false, error: "카테고리 선택" };
  const maker = d.maker === "self" || d.maker === "intro" ? d.maker : null;
  if (!maker) return { ok: false, error: "직접 만듦·소개 선택" };
  if (!body) return { ok: false, error: "설명 없음" };
  if ([...body].length > APP_LIMITS.body) return { ok: false, error: `설명은 ${APP_LIMITS.body}자까지` };
  const url = cleanAppUrl(d.url);
  if (url === false) return { ok: false, error: "https 주소만" };
  return { ok: true, value: { name, tagline, category, url, body, maker } };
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

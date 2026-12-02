// 첫 화면 배너 종류·순서 (순수 함수, 2026-12-02 사용자: 1번 배너는 운영자가 바꿈, 최소화하면 1번 내용)
export const BANNER_KEYS = ["A", "B"] as const;
export type BannerKey = (typeof BANNER_KEYS)[number];
export const BANNER_TITLE: Record<BannerKey, string> = {
  A: "바이브 코딩으로 만든 것들이 모이는 곳",
  B: "질문·정보·협업, 그리고 배포 전 성적표",
};

export function isBannerKey(v: unknown): v is BannerKey {
  return typeof v === "string" && (BANNER_KEYS as readonly string[]).includes(v);
}

/** 1번을 맨 앞에, 나머지는 원래 순서. 모르는 값이면 기본 순서. */
export function bannerOrder(first: unknown): BannerKey[] {
  const f: BannerKey = isBannerKey(first) ? first : "A";
  return [f, ...BANNER_KEYS.filter((k) => k !== f)];
}

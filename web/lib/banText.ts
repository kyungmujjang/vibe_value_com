// 이용 정지 기간·표시 (순수 함수, 2026-12-02 사용자: 30분·1일·30일·영구)
export const BAN_PERIODS = { "30m": "30분", "1d": "1일", "30d": "30일", forever: "영구" } as const;
export type BanPeriod = keyof typeof BAN_PERIODS;
export const BAN_REASONS = ["스팸·광고", "욕설·혐오", "개인정보·비밀 키", "사칭", "악성 링크", "기타"] as const;
export type BanReason = (typeof BAN_REASONS)[number];

const MS: Record<Exclude<BanPeriod, "forever">, number> = { "30m": 30 * 60_000, "1d": 86_400_000, "30d": 30 * 86_400_000 };

export const isBanPeriod = (p: unknown): p is BanPeriod => typeof p === "string" && Object.prototype.hasOwnProperty.call(BAN_PERIODS, p);
export const isBanReason = (r: unknown): r is BanReason => typeof r === "string" && (BAN_REASONS as readonly string[]).includes(r);

/** 끝나는 시각 (ISO). 영구면 null. */
export function banUntil(p: BanPeriod, now = Date.now()): string | null {
  return p === "forever" ? null : new Date(now + MS[p]).toISOString();
}

/** "12월 3일 14:05까지" (한국 시간) · 영구면 "영구". */
export function banUntilLabel(until: string | null): string {
  if (!until) return "영구";
  const d = new Date(until);
  if (!Number.isFinite(d.getTime())) return "영구";
  const f = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const g = (t: string) => f.find((x) => x.type === t)?.value ?? "";
  return `${g("month")}월 ${g("day")}일 ${g("hour")}:${g("minute")}까지`;
}

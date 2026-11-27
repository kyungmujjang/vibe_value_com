// 목록 시간 표시: 오늘이면 "22:09", 아니면 "11.26" (한국 시간)
export function shortTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const fmt = (x: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", ...o }).format(x);
  const day = (x: Date) => fmt(x, { year: "numeric", month: "2-digit", day: "2-digit" });
  if (day(d) === day(now)) return fmt(d, { hour: "2-digit", minute: "2-digit", hour12: false });
  const [, m, dd] = day(d).replace(/\s/g, "").split(".");
  return `${m}.${dd}`;
}

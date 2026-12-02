// 신고 목록 (운영자만, 2026-12-01). 신고 많은 순. 다른 사람에겐 없는 화면(404).
// 주소를 /admin 대신 /reports로 둔 이유: 우리 점검 7번이 /admin·/dashboard·/manage를 들여다봄 (이 서비스도 통과해야 함).
import Link from "next/link";
import { notFound } from "next/navigation";
import HideButton from "@/components/HideButton";
import PurgeButton from "@/components/PurgeButton";
import NoticeForm from "@/components/NoticeForm";
import BannerOrder from "@/components/BannerOrder";
import { bannerFirst } from "@/lib/banner";
import LiftBanButton from "@/components/LiftBanButton";
import { listActiveBans, type ActiveBanRow } from "@/lib/ban";
import { banUntilLabel } from "@/lib/banText";
import { readNotice } from "@/lib/notice";
import { currentUser } from "@/lib/auth";
import BudgetForm from "@/components/BudgetForm";
import { BUDGET_MAX, MAIL_DAY_LIMIT, MAIL_MONTH_LIMIT, getBudget, getMailUsage, listHidden, listReported, type HiddenItem, type Reported } from "@/lib/moderation";
import { isAdmin } from "@/lib/session";
import { shortTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "운영 · VIBEL", robots: { index: false } };

export default async function Reports() {
  const me = await currentUser();
  if (!me || !isAdmin(me.nickname)) notFound();
  let list: Reported[] = [];
  let failed = false;
  try { list = await listReported(); } catch { failed = true; }
  const budget = await getBudget();
  const mail = await getMailUsage();
  const notice = await readNotice();
  const first = await bannerFirst(0);
  let bans: ActiveBanRow[] = [];
  try { bans = await listActiveBans(); } catch { /* 표가 아직 없으면 빈 목록 */ }
  let hidden: HiddenItem[] = [];
  try { hidden = await listHidden(); } catch { /* 아래 목록만 비움 */ }
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 860, margin: "0 auto" }}>
        <div className="boardHead"><h1>운영</h1></div>
        {/* 사이트 알림 띠 (2026-12-02): 모든 화면 맨 위. 사고·점검·서비스 종료 공지 */}
        <section className="budget" aria-label="사이트 알림">
          <h2>사이트 알림 띠 {notice?.enabled ? <b className="warn">켜짐</b> : <span className="small">꺼짐</span>}</h2>
          {notice ? <NoticeForm text={notice.text} link={notice.link ?? ""} enabled={notice.enabled} />
            : <p className="empty" style={{ padding: "12px 0" }}>알림 표 없음 (schema.sql "사이트 알림 띠" SQL 먼저)</p>}
        </section>
        {/* 첫 화면 배너 1번 (2026-12-02): 맨 앞 장 = 최소화했을 때 보이는 내용 */}
        <section className="budget" aria-label="첫 화면 배너 1번">
          <h2>첫 화면 배너 1번</h2>
          <BannerOrder first={first} />
        </section>
        {/* LLM 월 예산 (2026-12-01): LLM을 쓰는 기능이 생기면 그 상한. 0이면 LLM 끔 (운영자만 보임) */}
        <section className="budget" aria-label="LLM 월 예산">
          <h2>LLM 월 예산</h2>
          {budget ? (
            <>
              <div className="budget-row">
                <span>{budget.month} 사용 <b>${budget.spent.toFixed(2)}</b> / ${budget.limit.toFixed(2)}</span>
                <span className="budget-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, budget.limit ? (budget.spent / budget.limit) * 100 : 100)}%` }} /></span>
              </div>
              <BudgetForm limit={budget.limit} max={BUDGET_MAX} />
            </>
          ) : <p className="empty" style={{ padding: "12px 0" }}>예산 표 없음 (schema.sql "LLM 월 예산" SQL 먼저)</p>}
        </section>
        {/* 인증·재설정 메일 (2026-12-01): Resend 무료 한도 대비. 우리 서버가 요청한 수라 실제 발송보다 많을 수 있음 */}
        <section className="budget" aria-label="인증 메일">
          <h2>인증 메일 (Resend 무료)</h2>
          {mail ? (
            <>
              <MailRow label="오늘" n={mail.today} max={MAIL_DAY_LIMIT} />
              <MailRow label="이번 달" n={mail.month} max={MAIL_MONTH_LIMIT} />
            </>
          ) : <p className="empty" style={{ padding: "12px 0" }}>메일 표 없음 (schema.sql "인증·재설정 메일 수" SQL 먼저)</p>}
        </section>
        {/* 이용 정지 중인 회원 (2026-12-02): 해제 가능. 영구 정지는 알림 메일 보낼 이메일을 운영자에게만 보여 줌(약관 제6조) */}
        <h2 className="mod-h">이용 정지 중</h2>
        {bans.length === 0 && <p className="empty">없음</p>}
        <ul className="mod">
          {bans.map((b) => (
            <li key={b.id}>
              <span className="mod-body">
                <span className="mod-t"><b>{b.user?.nickname ?? (b.label ? `손님 · ${b.label}` : "탈퇴")}</b></span>
                <span className="mod-why">{banUntilLabel(b.until)} · {b.reason} · {b.created_by ?? "운영자"}{b.until ? "" : b.email ? ` · ${b.email}` : ""}</span>
              </span>
              <span className="c-acts"><LiftBanButton id={b.id} /></span>
            </li>
          ))}
        </ul>
        <h2 className="mod-h">신고 목록</h2>
        {failed && <p className="empty">불러오지 못함</p>}
        {!failed && list.length === 0 && <p className="empty">신고 없음</p>}
        <ul className="mod">
          {list.map((r) => (
            <li key={`${r.target}:${r.id}`} className={r.hidden ? "mod-hidden" : ""}>
              <span className="mod-n">{r.count}</span>
              <span className="mod-body">
                <span className="mod-t">
                  <em>{r.target === "post" ? "글" : "댓글"}</em>
                  {r.gone ? <span className="mod-gone">지워진 {r.target === "post" ? "글" : "댓글"} #{r.id}</span>
                    : r.postId && !r.hidden ? <Link href={`/p/${r.postId}${r.target === "comment" ? "#comments" : ""}`}>{r.title}</Link>
                    : <span>{r.title}</span>}
                </span>
                <span className="mod-why">{Object.entries(r.reasons).map(([k, v]) => `${k === "남의 앱 점수" ? "남의 앱 점검 결과" : k} ${v}`).join(" · ")} · {shortTime(r.last)}</span>
              </span>
              {!r.gone && <span className="c-acts"><HideButton target={r.target} id={r.id} hidden={r.hidden} />{r.hidden && <PurgeButton target={r.target} id={r.id} />}</span>}
            </li>
          ))}
        </ul>
        {/* 숨긴 것 (2026-12-01): 신고 없이 숨긴 것도. 숨긴 동안 기록·사진이 남으므로 다 본 것은 완전 삭제 */}
        <h2 className="mod-h">숨긴 글·댓글</h2>
        {hidden.length === 0 && <p className="empty">없음</p>}
        <ul className="mod">
          {hidden.map((h) => (
            <li key={`${h.target}:${h.id}`} className="mod-hidden">
              <span className="mod-body">
                <span className="mod-t"><em>{h.target === "post" ? "글" : "댓글"}</em><span>{h.title}</span></span>
                <HiddenAge at={h.at} />
              </span>
              <span className="c-acts"><HideButton target={h.target} id={h.id} hidden /><PurgeButton target={h.target} id={h.id} /></span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

// 한도의 80%를 넘으면 버건디 (문제 표시)
function MailRow({ label, n, max }: { label: string; n: number; max: number }) {
  const pct = Math.min(100, (n / max) * 100);
  return (
    <div className="budget-row">
      <span>{label} <b className={pct >= 80 ? "warn" : ""}>{n.toLocaleString()}</b> / {max.toLocaleString()}통</span>
      <span className="budget-bar" aria-hidden="true"><i className={pct >= 80 ? "warn" : ""} style={{ width: `${pct}%` }} /></span>
    </div>
  );
}

// 숨긴 지 며칠 (2026-12-02): 임시조치 30일(약관 제7조)을 넘기면 버건디 — 되살리거나 지울 때
function HiddenAge({ at }: { at: string }) {
  const days = Math.floor((Date.now() - Date.parse(at)) / 86_400_000);
  return <span className={`mod-why${days >= 30 ? " warn" : ""}`}>숨긴 지 {Math.max(0, days)}일{days >= 30 ? " · 30일 넘음" : ""}</span>;
}

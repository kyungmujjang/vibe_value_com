import Link from "next/link";
// 무료 점검 결과 (2026-11-29): 무엇이 문제인지만. 근거·위치·고치는 법은 유료 정밀 점검에서.
// 경보(지금 고칠 것) → 등급 묶음(등급이 나온 것만) → 그 밖·다듬기(안 된 것만). 색은 검정·회색 + 문제만 버건디.
export type Grade = "S" | "A" | "B" | "C" | "F";
export type QuickResult = {
  mode: "quick_url" | "quick_code";
  alarms: { id: number; title: string; reissue: boolean }[];
  clear: boolean;
  blocked?: boolean;
  grades: { key: string; name: string; grade: Grade | null }[];
  others: { name: string; ok: boolean }[];
  polish: { name: string; ok: boolean }[];
};

/** shareUrl이 있으면(배포 주소 점검 + 앱 등록이 열려 있을 때) 앱 게시판 등록으로 바로 이어짐. */
export default function QuickResultView({ result, target, shareUrl = "" }: { result: QuickResult; target: string; shareUrl?: string }) {
  const graded = result.grades.filter((g) => g.grade);
  const misc = [...result.others, ...result.polish].filter((o) => !o.ok);
  return (
    <section className="qr" aria-label="점검 결과">
      <h2 className="qr-h">{target}</h2>
      {result.blocked && <div className="qr-ok qr-first qr-mut">자동 점검을 막은 사이트</div>}
      {result.alarms.map((a, i) => (
        <div key={a.id} className={`qr-al${i === 0 ? " qr-first" : ""}`}><b>{a.title}{a.reissue ? " · 재발급" : ""}</b></div>
      ))}
      {result.clear && !result.blocked && <div className="qr-ok qr-first">키·DB 노출 못 찾음</div>}
      {graded.map((g) => (
        <div key={g.key} className="qr-row">
          <span className={`qr-g${g.grade === "F" ? " qr-f" : ""}`}>{g.grade}</span>
          <span className="qr-n">{g.name}</span>
        </div>
      ))}
      {misc.map((o) => (
        <div key={o.name} className="qr-row">
          <span className="qr-g" />
          <span className="qr-n">{o.name}</span>
          <span className="qr-m qr-bad">{o.name === "내 개인정보" || o.name === "넓은 권한" ? "있음" : "안 됨"}</span>
        </div>
      ))}
      {shareUrl && !result.blocked && <Link href={`/apps/new?url=${encodeURIComponent(shareUrl)}`} className="btn qr-share">프로젝트 글로 올리기</Link>}
    </section>
  );
}

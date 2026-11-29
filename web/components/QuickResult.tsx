// 무료 점검 결과 (2026-11-29 재결정): 총점 없음 · 경보 → 등급 묶음 → 그 밖 → 다듬기.
// 깔끔하게: 한 줄에 정보 하나, 색은 검정·회색 + 문제만 버건디. "고치는 법" 버튼 없음 (CLAUDE.md "결과 표시").
export type Grade = "S" | "A" | "B" | "C" | "F";
export type QuickResult = {
  mode: "quick_url" | "quick_code";
  alarms: { id: number; title: string; reissue: boolean }[];
  keys: string[];
  clear: boolean;
  blocked?: boolean;
  grades: { key: string; name: string; grade: Grade | null; note: string }[];
  others: { name: string; ok: boolean }[];
  polish: { name: string; ok: boolean }[];
};

export default function QuickResultView({ result, target }: { result: QuickResult; target: string }) {
  const today = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date()).replace(/\s/g, "").replace(/\.$/, "");
  return (
    <section className="qr" aria-label="점검 결과">
      <div className="qr-k">무료 점검 · {today}</div>
      <h2 className="qr-h">{target}</h2>

      {result.blocked && <div className="qr-row qr-first"><span className="qr-n qr-mut">자동 점검을 막은 사이트</span></div>}
      {result.alarms.map((a, i) => (
        <div key={a.id} className={`qr-al${i === 0 ? " qr-first" : ""}`}>
          <b>{a.title}{a.reissue ? " · 재발급" : ""}</b>
          {a.reissue && result.keys.length > 0 && i === result.alarms.findIndex((x) => x.reissue) && (
            <ul className="qr-keys">{result.keys.slice(0, 5).map((k) => <li key={k}>{k}</li>)}</ul>
          )}
        </div>
      ))}
      {result.clear && !result.blocked && <div className="qr-ok qr-first">키·DB 노출 못 찾음</div>}

      {result.grades.map((g) => (
        <div key={g.key} className={`qr-row${g.grade ? "" : " qr-na"}`}>
          <span className={`qr-g${g.grade === "F" ? " qr-f" : ""}`}>{g.grade ?? "–"}</span>
          <span className="qr-n">{g.name}</span>
          <span className="qr-m">{g.note}</span>
        </div>
      ))}
      {result.others.map((o) => (
        <div key={o.name} className="qr-row">
          <span className="qr-g" />
          <span className="qr-n">{o.name}</span>
          <span className={`qr-m${o.ok ? "" : " qr-bad"}`}>{o.ok ? "못 찾음" : "있음"}</span>
        </div>
      ))}
      {result.polish.map((o) => (
        <div key={o.name} className="qr-row">
          <span className="qr-g" />
          <span className="qr-n">{o.name}</span>
          <span className={`qr-m${o.ok ? "" : " qr-bad"}`}>{o.ok ? "됨" : "안 됨"}</span>
        </div>
      ))}
      <div className="qr-foot">정밀 점검 10가지 더 · 문제 못 찾음 ≠ 안전 보증</div>
    </section>
  );
}

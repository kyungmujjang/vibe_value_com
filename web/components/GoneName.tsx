// 탈퇴한 작성자 (2026-12-02 사용자): 닉네임은 그대로, 모양은 비회원(손님) 이름처럼 — 회색·보통 굵기·누를 수 없음.
// 회원 이름(검정 굵게)과 달라서, 나중에 같은 닉네임으로 가입한 회원과 구분됨. 적어 둔 닉네임이 없는 옛 글은 "탈퇴".
export default function GoneName({ nick, className = "member" }: { nick?: string | null; className?: string }) {
  const cls = className.replace(/\bmember\b/, "").trim();
  return <span className={`${cls ? `${cls} ` : ""}anon gone`}>{nick || "탈퇴"}</span>;
}

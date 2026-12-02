// 탈퇴한 작성자 (2026-12-02 사용자: 탈퇴해도 닉네임은 그대로, "탈퇴" 표시도 없음). 탈퇴 전에 적어 둔 닉네임이 없는 옛 글은 "탈퇴".
export default function GoneName({ nick, className = "member" }: { nick?: string | null; className?: string }) {
  return <span className={className}>{nick || "탈퇴"}</span>;
}

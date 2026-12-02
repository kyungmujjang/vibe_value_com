// 탈퇴한 작성자 (2026-12-02 사용자: 탈퇴해도 닉네임은 그대로). 닉네임 옆 작은 "탈퇴" — 30일 뒤 같은 닉네임을 다른 사람이 쓸 수 있어 구분용.
// 탈퇴 전에 적어 둔 닉네임이 없는 옛 글은 "탈퇴"만.
export default function GoneName({ nick, className = "member" }: { nick?: string | null; className?: string }) {
  if (!nick) return <span className={className}>탈퇴</span>;
  return <span className={className}>{nick}<span className="gone-tag">탈퇴</span></span>;
}

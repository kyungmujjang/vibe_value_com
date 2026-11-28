// 추천 = 바나나, 비추 = 가지 (2026-11-29 사용자 결정). 실제 모양을 닮게 직접 그린 SVG (이모지 아님).
export function Banana({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      {/* 초승달처럼 휜 몸: 바깥 곡선(오른쪽 아래로 불룩) + 안쪽 곡선 */}
      <path d="M22.6 6.4c3.2 6.4 2 14.6-4.6 19.4-4.4 3.2-10 3.4-13.6 1.2 4.6-.4 9-2.4 12-6 3.2-3.8 4.6-8.8 3.8-14z"
        fill="#FFD43B" stroke="#B07A00" strokeWidth="1.3" strokeLinejoin="round" />
      {/* 모서리 결 */}
      <path d="M21.6 8.4c1.4 5.6-.4 11.4-5 15" fill="none" stroke="#E0A800" strokeWidth="1.2" strokeLinecap="round" />
      {/* 꼭지 */}
      <path d="M20.2 7.1l.6-3.4 2.6-.2.2 3.3z" fill="#7A5A1E" stroke="#5A3F12" strokeWidth=".8" strokeLinejoin="round" />
      {/* 끝 */}
      <path d="M4.4 27c.5-.6 1.4-.9 2.2-.8l-.6 1.5z" fill="#4A3410" />
    </svg>
  );
}
export function Eggplant({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      {/* 물방울 몸: 위는 가늘고 아래는 둥글게, 살짝 휨 */}
      <path d="M17.2 9.6c5.6.6 9.4 7 7.4 13.4-1.8 5.6-8.6 7.8-13.2 4.6-3.8-2.6-3.6-7.6-1-10.8 2.2-2.6 3-4.8 3.4-6.2.6-.9 2-1.2 3.4-1z"
        fill="#7B3FA0" stroke="#4E2468" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M13.2 24.4c-2-1.8-2-5 .2-7.6" fill="none" stroke="#A774C8" strokeWidth="1.6" strokeLinecap="round" />
      {/* 초록 꽃받침 + 꼭지 */}
      <path d="M12.4 10.4c1.6-.2 3-1.2 3.8-2.6.8 1.4 2.4 2.2 4 2.2-.8 1.2-.9 2.8-.3 4.1-1.5-.4-3.1 0-4.3 1-.2-1.6-1.4-3.4-3.2-4.7z"
        fill="#3E9B4F" stroke="#26703A" strokeWidth="1" strokeLinejoin="round" />
      <path d="M16.6 8.2c.2-2 .9-3.6 2.2-4.8" fill="none" stroke="#26703A" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

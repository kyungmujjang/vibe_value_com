// 추천 = 바나나, 비추 = 오이 (2026-11-29 사용자 결정, 가지 → 오이: 둘이 비슷한 휜 모양). 실제 모양을 닮게 직접 그린 SVG (이모지 아님).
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
export function Cucumber({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      {/* 바나나처럼 휜 길쭉한 몸, 양 끝 둥글게 */}
      <path d="M22.4 5.2c2.8 1 3.6 4.4 2.6 8.6-1.4 5.8-6.4 11.2-12 13.4-3.2 1.2-6.6 1-7.8-1-.8-1.4 0-3 1.6-3.4 4.2-1 8.2-3.8 10.6-7.6 1.8-2.8 2.6-5.6 2.6-8 0-1.4 1.2-2.4 2.4-2z"
        fill="#4FA04A" stroke="#2E6B2A" strokeWidth="1.3" strokeLinejoin="round" />
      {/* 밝은 줄무늬 */}
      <path d="M22.6 8.2c.2 5.4-4.4 12.4-11.6 15.6" fill="none" stroke="#86C97A" strokeWidth="1.5" strokeLinecap="round" />
      {/* 오돌토돌 */}
      <circle cx="20.8" cy="12.6" r=".9" fill="#D4EDC2" />
      <circle cx="17.6" cy="17.8" r=".9" fill="#D4EDC2" />
      <circle cx="13.4" cy="21.8" r=".9" fill="#D4EDC2" />
      <circle cx="23.4" cy="15.2" r=".8" fill="#D4EDC2" />
      <circle cx="9.4" cy="24.6" r=".8" fill="#D4EDC2" />
      {/* 꼭지 */}
      <path d="M21.8 5.4l1-2.6 1.8.6-.6 2.6z" fill="#6B8E23" stroke="#3F5A12" strokeWidth=".8" strokeLinejoin="round" />
    </svg>
  );
}

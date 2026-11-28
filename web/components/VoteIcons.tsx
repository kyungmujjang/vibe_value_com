// 추천 = 바나나, 비추 = 오이 (2026-11-29 사용자 결정, 가지 → 오이: 둘이 비슷한 휜 모양). 실제 모양을 닮게 직접 그린 SVG (이모지 아님).
// 통통한 초승달 몸 (바깥 곡선 + 안쪽 곡선)
const BANANA = "M23 6C26.5 12.5 25 21 18.4 25.8 14 29 8.4 29.2 4.6 27.2 8.5 26.4 12.6 24 15.4 20.6 18.4 16.8 19.6 11.6 18.6 6.4Z";

/** peeled: 추천 10개 이상(인기글)이면 껍질이 반쯤 까진 바나나. */
export function Banana({ size = 28, peeled = false }: { size?: number; peeled?: boolean }) {
  if (peeled) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        {/* 속살 (위쪽으로 드러남) */}
        <path d="M19.2 4.2c2.6-.6 4.6 1.4 5 4.8.6 5-1.2 9.6-4.4 12.4l-5.4-1.6c2.4-3 3.4-6.8 3.4-10.8 0-2.2.4-4.2 1.4-4.8z"
          fill="#FFF1C4" stroke="#C9A24A" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M21 7.4c.6 3.6-.2 7.4-2.4 10.6" fill="none" stroke="#F3DC94" strokeWidth="1.2" strokeLinecap="round" />
        {/* 아래 껍질 몸 */}
        <path d="M24.4 17.4C23.4 21.2 21.4 24 18.4 25.8 14 29 8.4 29.2 4.6 27.2 8.5 26.4 12.6 24 15.4 20.6 16 19.8 16.6 18.8 17 17.8Z"
          fill="#FFD43B" stroke="#B07A00" strokeWidth="1.3" strokeLinejoin="round" />
        {/* 껍질 날개 셋: 왼쪽·오른쪽으로 늘어지고 하나는 앞 */}
        <path d="M17.2 18c-2.4-1.2-5.2-.8-7.4 1-.8.6-.4 1.6.4 1.4 2.4-.6 4.6 0 6.2 1.4z" fill="#FFD43B" stroke="#B07A00" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M24.2 17.6c2.2-1.6 4.8-1.6 6.6-.2.6.6.2 1.4-.6 1.2-2.2-.4-4 .4-5.4 1.8z" fill="#FFD43B" stroke="#B07A00" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M20.4 19.6c-.6 2.4-.2 4.8 1.2 6.6.4.6 1.2.4 1.2-.4-.2-2 .4-4 1.6-5.4z" fill="#F5C518" stroke="#B07A00" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M4.4 27c.5-.6 1.4-.9 2.2-.8l-.6 1.5z" fill="#4A3410" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d={BANANA} fill="#FFD43B" stroke="#B07A00" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M22.6 9c1.2 5.4-.8 11-5.4 14.6" fill="none" stroke="#E0A800" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M18.8 6.6l.4-3.6 3-.2.8 3.4z" fill="#7A5A1E" stroke="#5A3F12" strokeWidth=".8" strokeLinejoin="round" />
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

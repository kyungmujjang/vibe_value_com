// 추천 = 바나나, 비추 = 가지 (2026-11-29 사용자 결정). 그림은 직접 그린 SVG (이모지 아님).
export function Banana({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 17c2.5 7.5 13 9 19.5 2.5C27.5 16.4 28.6 12 27.6 7.6l1.2-2.2-2.6-.4c-.6 6.2-5.2 12.3-12.2 13.1C10.8 18.5 7.6 17.9 5 17z"
        fill="#FFC72C" stroke="#B07A00" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M8 19.5c4.6 2.6 11.4 1.8 15.2-3" fill="none" stroke="#E6A800" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M26.3 5l2.4.4-.9 1.8z" fill="#5A3A1A" />
      <circle cx="5.3" cy="17.2" r="1.1" fill="#5A3A1A" />
    </svg>
  );
}
export function Eggplant({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M20.5 9.5c4 3.4 3.7 10.6-1.3 15.6S7.4 29.6 5.2 26.6c-2.2-3 1.4-6.8 4.6-10.2 3.4-3.6 6.9-9.8 10.7-6.9z"
        fill="#7B3FA0" stroke="#4E2468" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M9.5 22.5c1.6-1.6 3-3.6 4.3-5.6" fill="none" stroke="#A774C8" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M17.2 9.3c1.6-2.4 4.9-2.9 6.8-1.3-.2 2-1.5 3.3-3.2 3.6.3 1.5-.6 2.6-1.9 2.9-.2-1.8-1-3.8-1.7-5.2z"
        fill="#3E9B4F" stroke="#26703A" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M22.6 7.6c.8-1.6 2.2-3 3.9-3.6" fill="none" stroke="#26703A" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

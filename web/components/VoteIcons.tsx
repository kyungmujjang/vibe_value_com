// 추천 = 바나나, 비추 = 가지 (2026-11-29 사용자 결정). 둘은 같은 몸 모양·크기·기울기, 색과 꼭지만 다름. 직접 그린 SVG (이모지 아님).
const BODY = "M6.2 25.6C3.4 22.3 5.6 16.4 10.6 11.6c4-3.8 8.4-5.6 12.2-4.9 1.9 2.3.8 6.3-2.8 10.9-4 5.1-9.7 10.6-13.8 8z";
const SHINE = "M8.6 21.6c1.7-3.6 5-7.4 9.4-10.4";

export function Banana({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d={BODY} fill="#FFC72C" stroke="#B07A00" strokeWidth="1.4" strokeLinejoin="round" />
      <path d={SHINE} fill="none" stroke="#FFE38A" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M21.6 7.6l2.6-3.2 1.9 1.3-2.2 3.4z" fill="#6B4A1E" />
      <circle cx="6.4" cy="25.2" r="1.1" fill="#6B4A1E" />
    </svg>
  );
}
export function Eggplant({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d={BODY} fill="#7B3FA0" stroke="#4E2468" strokeWidth="1.4" strokeLinejoin="round" />
      <path d={SHINE} fill="none" stroke="#A774C8" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M17.6 8.4c1.4-.4 2.8-1.4 3.8-2.6.9 1.3 2.6 2 4.2 1.9-.6 1.5-.4 3.2.4 4.5-1.6-.1-3.2.6-4.2 1.8-.6-1.6-2.1-2.9-4.2-3.3.4-.6.4-1.5 0-2.3z"
        fill="#3E9B4F" stroke="#26703A" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M23.4 6.2l2.2-2.8" fill="none" stroke="#26703A" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

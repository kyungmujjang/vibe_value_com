import { useState } from "react";
import { createRoot } from "react-dom/client";
function App() {
  const [n, setN] = useState(0);
  return (
    <div>
      <p>{n}</p>
      <button onClick={() => setN(n + 1)}>정상: 숫자 올리기</button>
      <button onClick={() => {}}>가짜: 빈 처리</button>
      <button>가짜: 처리 없음</button>
      <button onClick={() => alert("준비 중입니다")}>가짜: 준비 중 알림만</button>
      <form onSubmit={(e) => { e.preventDefault(); setN(0); }}>
        <input required /><button type="submit">정상: 폼 제출</button>
      </form>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);

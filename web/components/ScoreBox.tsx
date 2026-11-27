"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 게시판 옆 점수 내기 칸: 주소를 넣으면 /score 로 넘겨 바로 점검
export default function ScoreBox() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  return (
    <section className="box dark">
      <h2>점수 내기</h2>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          const v = url.trim();
          router.push(v ? `/score?url=${encodeURIComponent(v)}` : "/score");
        }}
      >
        <label htmlFor="scoreUrl" className="sr">점수 낼 배포 주소</label>
        <input id="scoreUrl" className="input" placeholder="배포 주소 · 코드는 다음 화면" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="btn yellow">점수</button>
      </form>
      <span className="small">가입 없이 · 하루 3번 · 코드 저장 안 함</span>
    </section>
  );
}

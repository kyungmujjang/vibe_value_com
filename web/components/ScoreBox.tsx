"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 게시판 옆 평가 칸: 주소를 넣으면 /score 로 넘겨 바로 평가
export default function ScoreBox() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  return (
    <section className="box score-in">
      <h2>성적표</h2>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          const v = url.trim();
          router.push(v ? `/score?url=${encodeURIComponent(v)}` : "/score");
        }}
      >
        <label htmlFor="scoreUrl" className="sr">채점할 배포 주소</label>
        <input id="scoreUrl" className="input" placeholder="배포 주소" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="btn">성적표 받기</button>
      </form>
    </section>
  );
}

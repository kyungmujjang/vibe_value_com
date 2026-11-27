// 공유 미리보기 이미지 (24번 og:image). 글꼴 파일을 안 받으려고 영문·숫자만 씀.
import { ImageResponse } from "next/og";

export const alt = "VIBEL";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#14142B", gap: 24 }}>
        <div style={{ fontSize: 200, fontWeight: 900, color: "#FFE14D", letterSpacing: 12 }}>VIBEL</div>
        <div style={{ fontSize: 44, color: "#D6D6EE" }}>vibe coding community · score 0-100</div>
      </div>
    ),
    size,
  );
}

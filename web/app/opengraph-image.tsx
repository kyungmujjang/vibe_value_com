// 공유 미리보기 이미지 (24번 og:image). 글꼴 파일을 안 받으려고 영문·숫자만 씀.
import { ImageResponse } from "next/og";

export const alt = "VIBEL";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#B0244A", gap: 56 }}>
        <svg width="220" height="220" viewBox="0 0 24 24" style={{ borderRadius: 40, boxShadow: "0 0 0 8px #fff" }}>
          <path d="M0 0H24L0 24Z" fill="#B0244A" />
          <path d="M24 0V24H0Z" fill="#FFC72C" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 170, fontWeight: 900, color: "#fff", letterSpacing: 10, lineHeight: 1 }}>VIBEL</div>
          <div style={{ fontSize: 40, color: "#FFE7A3" }}>vibe coding community · score 0-100</div>
        </div>
      </div>
    ),
    size,
  );
}

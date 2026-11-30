// 성적표 공유 이미지 (2026-11-30 사용자 결정: 결과가 좋든 나쁘든 공유 가능, 이미지에는 등급만).
// 묶음 이름 + 등급 글자만 그림. 경보 이름·주소·코드·파일 이름은 넣지 않음 (구멍 내용 비공개 원칙).
// 브라우저 안에서 canvas로 그림 → 휴대폰은 공유 창(인스타그램 등), 안 되면 이미지 저장.

export type ShareGrade = { name: string; grade: string };

const W = 1080, H = 1920;
const BRAND = "#B0244A", YELLOW = "#FFC72C";

// 등급마다 다른 효과 (2026-11-30 사용자 결정: 홀로그램 카드 + 등급별로 효과가 달라야 함)
// S 무지개 홀로그램 · A 금 · B 은 · C 동 · F 빨간 경고
type Look = { stops: string[]; glow: string; edge: string; tile: string };
const LOOK: Record<string, Look> = {
  S: { stops: ["#FF5FA2", "#FFC72C", "#7CFFB2", "#5FD0FF", "#B78CFF"], glow: "#FFFFFF", edge: "rainbow", tile: "rgba(255,255,255,.14)" },
  A: { stops: ["#FFF1B0", "#FFC72C", "#C98A12"], glow: "#FFC72C", edge: "#FFC72C", tile: "rgba(255,199,44,.10)" },
  B: { stops: ["#FFFFFF", "#C9D1DC", "#8A95A5"], glow: "#DDE6F2", edge: "#C9D1DC", tile: "rgba(255,255,255,.07)" },
  C: { stops: ["#F3C29A", "#C77B45", "#7E4524"], glow: "#C77B45", edge: "#B06B3A", tile: "rgba(199,123,69,.08)" },
  F: { stops: ["#FF8FA8", "#FF3B6B", "#B0244A"], glow: "#FF3B6B", edge: "#FF3B6B", tile: "rgba(255,59,107,.12)" },
};

function rainbow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: string[]) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  return gr;
}

function sparkle(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.save(); g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 18; g.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, rad = k % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  g.closePath(); g.fill(); g.restore();
}

export async function drawShareImage(grades: ShareGrade[]): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  if (!g) throw new Error("canvas");
  try { await document.fonts?.ready; } catch { /* 글꼴 못 기다려도 그림 */ }
  const sans = "'Noto Sans KR', system-ui, sans-serif";

  // 바탕: 짙은 버건디 그라데이션 + 사선 빛줄기
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#2A0A14"); bg.addColorStop(0.55, "#5E1027"); bg.addColorStop(1, "#120408");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    g.save(); g.globalAlpha = 0.07; g.translate(W / 2, H / 2); g.rotate(-0.5);
    g.fillStyle = i % 2 ? YELLOW : "#fff"; g.fillRect(-1400 + i * 210, -1400, 90, 2800); g.restore();
  }
  // 카드 테두리 (금빛)
  g.beginPath(); g.roundRect(70, 140, W - 140, H - 280, 56);
  g.save(); g.shadowColor = YELLOW; g.shadowBlur = 40;
  g.lineWidth = 10; g.strokeStyle = rainbow(g, 0, 0, W, 0, [YELLOW, "#FFF6D0", YELLOW]); g.stroke(); g.restore();
  g.beginPath(); g.roundRect(84, 154, W - 168, H - 308, 46); g.lineWidth = 2; g.strokeStyle = "rgba(255,241,176,.45)"; g.stroke();
  // 홀로그램 광택: 카드 안을 사선으로 가로지르는 무지개 띠 (2026-11-30 "더 화려하게")
  g.save(); g.beginPath(); g.roundRect(70, 140, W - 140, H - 280, 56); g.clip(); g.globalCompositeOperation = "screen";
  for (const [off, a] of [[-300, 0.16], [520, 0.10]] as const) {
    const sh = g.createLinearGradient(off, 0, off + 900, 700);
    ["transparent", "#FF5FA2", "#FFC72C", "#7CFFB2", "#5FD0FF", "#B78CFF", "transparent"].forEach((c, k, arr) => sh.addColorStop(k / (arr.length - 1), c));
    g.globalAlpha = a; g.fillStyle = sh; g.fillRect(0, 0, W, H);
  }
  g.restore();
  // 배경 반짝이 (자리 고정 — 같은 성적이면 같은 그림)
  for (const [x, y, r] of [[930, 300, 14], [180, 470, 10], [960, 1560, 12], [150, 1640, 9], [560, 250, 8], [880, 900, 7]] as const) sparkle(g, x, y, r, "rgba(255,246,208,.9)");

  // 로고 + 제목
  const lx = 130, ly = 210, ls = 72;
  g.fillStyle = BRAND; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + ls, ly); g.lineTo(lx, ly + ls); g.closePath(); g.fill();
  g.fillStyle = YELLOW; g.beginPath(); g.moveTo(lx + ls, ly); g.lineTo(lx + ls, ly + ls); g.lineTo(lx, ly + ls); g.closePath(); g.fill();
  g.fillStyle = "#fff"; g.font = `900 64px ${sans}`; g.textBaseline = "middle"; g.textAlign = "left"; g.fillText("VIBEL", lx + ls + 26, ly + ls / 2 + 2);
  g.save(); g.shadowColor = "rgba(255,199,44,.6)"; g.shadowBlur = 30; g.fillStyle = rainbow(g, 0, 340, 0, 440, ["#FFF6D0", YELLOW, "#C98A12"]);
  g.font = `900 110px ${sans}`; g.textBaseline = "alphabetic"; g.fillText("성적표", 130, 440); g.restore();

  const rows = grades.slice(0, 7);
  const top = 500, room = H - 300 - top - 120;
  const rowH = Math.min(320, Math.floor(room / Math.max(1, rows.length)));
  const tileH = rowH - 30, big = Math.min(200, Math.round(tileH * 0.72));
  rows.forEach((r, i) => {
    const L = LOOK[r.grade] || LOOK.B;
    const y = top + i * rowH, x = 130, w = W - 260;
    g.beginPath(); g.roundRect(x, y, w, tileH, 40); g.fillStyle = L.tile; g.fill();
    g.save(); g.shadowColor = L.glow; g.shadowBlur = r.grade === "S" ? 40 : 24;
    g.lineWidth = L.edge === "rainbow" ? 7 : 4;
    g.strokeStyle = L.edge === "rainbow" ? rainbow(g, x, y, x + w, y + tileH, L.stops) : L.edge; g.stroke(); g.restore();
    if (r.grade === "S") { // 타일 안 무지개 광택
      g.save(); g.beginPath(); g.roundRect(x, y, w, tileH, 40); g.clip(); g.globalAlpha = 0.18; g.globalCompositeOperation = "screen";
      g.fillStyle = rainbow(g, x, y, x + w, y + tileH, ["transparent", ...L.stops, "transparent"]); g.fillRect(x, y, w, tileH); g.restore();
    }
    if (r.grade === "F") { // 경고 사선 줄무늬
      g.save(); g.beginPath(); g.roundRect(x, y, w, tileH, 40); g.clip(); g.globalAlpha = 0.12; g.fillStyle = "#FF3B6B";
      for (let k = -tileH; k < w; k += 56) { g.beginPath(); g.moveTo(x + k, y + tileH); g.lineTo(x + k + 28, y + tileH); g.lineTo(x + k + 28 + tileH, y); g.lineTo(x + k + tileH, y); g.closePath(); g.fill(); }
      g.restore();
    }
    const cx = x + 170, cy = y + tileH / 2;
    g.save(); g.shadowColor = L.glow; g.shadowBlur = r.grade === "S" ? 70 : 45;
    g.fillStyle = rainbow(g, cx - big / 2, cy - big / 2, cx + big / 2, cy + big / 2, L.stops);
    g.font = `900 ${big}px ${sans}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(r.grade, cx, cy + big * 0.04); g.restore();
    if (r.grade === "S") { sparkle(g, cx + big * 0.55, cy - big * 0.45, 26, "#fff"); sparkle(g, cx - big * 0.55, cy + big * 0.4, 18, "#FFF6D0"); sparkle(g, x + w - 70, y + 50, 16, "#fff"); }
    if (r.grade === "A") sparkle(g, cx + big * 0.5, cy - big * 0.42, 18, "#FFF1B0");
    g.fillStyle = "#fff"; g.font = `800 ${Math.min(64, Math.round(tileH * 0.25))}px ${sans}`; g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(r.name, x + 330, cy + 2);
  });
  if (!rows.length) { g.fillStyle = "rgba(255,255,255,.7)"; g.font = `700 56px ${sans}`; g.textBaseline = "middle"; g.textAlign = "left"; g.fillText("등급 없음", 130, top + 80); }

  g.fillStyle = "rgba(255,255,255,.6)"; g.font = `500 38px ${sans}`; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.fillText("문제 못 찾음 ≠ 안전 보증", W / 2, H - 200);

  return await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("toBlob"))), "image/png"));
}

// 공유 전 미리보기 (2026-12-01 사용자 결정: 무엇이 공유되는지 먼저 보여 줌) → 미리보기 창에서 공유·저장을 고름.
const FILE_NAME = "vibel-grades.png";
type ShareNav = Navigator & { canShare?: (d: { files: File[] }) => boolean };

/** 이 기기에서 이미지 파일 공유 창을 쓸 수 있나 (휴대폰·아이패드 대부분). */
export function canShareImage(blob: Blob): boolean {
  const nav = navigator as ShareNav;
  try { return Boolean(typeof nav.canShare === "function" && nav.canShare({ files: [new File([blob], FILE_NAME, { type: "image/png" })] })); } catch { return false; }
}

/** 공유 창(인스타그램 등). 사용자가 닫으면 false. */
export async function shareImage(blob: Blob): Promise<boolean> {
  try { await navigator.share({ files: [new File([blob], FILE_NAME, { type: "image/png" })] }); return true; }
  catch { return false; }
}

/** 이미지 파일로 저장 (내려받기). */
export function saveImage(blob: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = FILE_NAME;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

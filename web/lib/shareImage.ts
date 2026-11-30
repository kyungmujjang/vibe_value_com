// 점검 결과 공유 이미지 (2026-11-30 사용자 결정: 결과가 좋든 나쁘든 공유 가능, 이미지에는 등급만).
// 묶음 이름 + 등급 글자만 그림. 경보 이름·주소·코드·파일 이름은 넣지 않음 (구멍 내용 비공개 원칙).
// 브라우저 안에서 canvas로 그림 → 휴대폰은 공유 창(인스타그램 등), 안 되면 이미지 저장.

export type ShareGrade = { name: string; grade: string };

const W = 1080, H = 1920;
const INK = "#23191D", MUTED = "#6E6168", BRAND = "#B0244A", YELLOW = "#FFC72C", LINE = "#ECE8EA";

export async function drawShareImage(grades: ShareGrade[]): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  if (!g) throw new Error("canvas");
  try { await document.fonts?.ready; } catch { /* 글꼴 못 기다려도 그림 */ }
  const sans = "'Noto Sans KR', system-ui, sans-serif";
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);

  // 등급 줄 수에 맞춰 가운데 정렬 (줄이 적으면 아래가 텅 비던 것)
  const rows = grades.slice(0, 7);
  const rowH = 170;
  const blockH = 72 + 210 + 140 + Math.max(1, rows.length) * rowH + 120 + 40;
  const oy = Math.max(120, Math.round((H - blockH) / 2)) - 140;
  // 로고: 대각선 두 색 정사각형 + VIBEL
  const lx = 96, ly = 140 + oy, ls = 72;
  g.fillStyle = BRAND; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + ls, ly); g.lineTo(lx, ly + ls); g.closePath(); g.fill();
  g.fillStyle = YELLOW; g.beginPath(); g.moveTo(lx + ls, ly); g.lineTo(lx + ls, ly + ls); g.lineTo(lx, ly + ls); g.closePath(); g.fill();
  g.fillStyle = INK; g.font = `900 64px 'Orbitron', ${sans}`; g.textBaseline = "middle"; g.fillText("VIBEL", lx + ls + 28, ly + ls / 2 + 2);

  g.font = `900 88px ${sans}`; g.textBaseline = "alphabetic"; g.fillText("평가 등급", 96, 420 + oy);
  g.fillStyle = INK; g.fillRect(96, 470 + oy, W - 192, 6);

  const top = 560 + oy;
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    g.fillStyle = r.grade === "F" ? BRAND : INK;
    g.font = `900 120px ${sans}`; g.textBaseline = "middle"; g.textAlign = "center";
    g.fillText(r.grade, 96 + 60, y + rowH / 2);
    g.textAlign = "left"; g.fillStyle = INK; g.font = `700 60px ${sans}`;
    g.fillText(r.name, 96 + 170, y + rowH / 2 + 2);
    g.fillStyle = LINE; g.fillRect(96, y + rowH - 2, W - 192, 2);
  });
  if (!rows.length) { g.fillStyle = MUTED; g.font = `700 56px ${sans}`; g.textBaseline = "middle"; g.fillText("등급 없음", 96, top + 80); }

  g.fillStyle = MUTED; g.font = `500 40px ${sans}`; g.textBaseline = "alphabetic"; g.textAlign = "left";
  g.fillText("문제 못 찾음 ≠ 안전 보증", 96, top + Math.max(1, rows.length) * rowH + 120);

  return await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("toBlob"))), "image/png"));
}

/** 공유: 휴대폰은 공유 창(파일 공유 지원 시), 아니면 이미지 저장. 성공하면 true. */
export async function shareGrades(grades: ShareGrade[]): Promise<boolean> {
  const blob = await drawShareImage(grades);
  const file = new File([blob], "vibel-grades.png", { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return true; }
    catch (e) { if (e instanceof DOMException && e.name === "AbortError") return false; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "vibel-grades.png";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

"use client";
// 바닥줄 "PC 화면" ↔ "모바일 화면" (2026-12-01 사용자): 휴대폰에서 PC 폭(1200)으로 보기. 화면 폭 meta만 바꿈, 고른 것은 이 기기에만 기억.
// 큰 화면(가로 900 이상)에서는 처음부터 PC 화면이라 단추를 안 보임 (PC 화면을 켜 둔 상태면 되돌리기 단추는 보임).
import { useEffect, useState } from "react";

const KEY = "vb_view";
const DESKTOP = "width=1200";
const MOBILE = "width=device-width, initial-scale=1";

function apply(desktop: boolean) {
  document.querySelector('meta[name="viewport"]')?.setAttribute("content", desktop ? DESKTOP : MOBILE);
}

export default function ViewToggle() {
  const [desktop, setDesktop] = useState(false);
  const [show, setShow] = useState(false);
  useEffect(() => {
    let on = false;
    try { on = localStorage.getItem(KEY) === "desktop"; } catch { /* 저장소를 못 쓰면 매번 모바일 */ }
    if (on) apply(true);
    setDesktop(on);
    setShow(on || window.innerWidth < 900); // PC 화면을 켜기 전 폭 = 기기 폭
  }, []);
  if (!show) return null;
  return (
    <button type="button" className="foot-view" onClick={() => {
      const next = !desktop;
      apply(next);
      setDesktop(next);
      try { if (next) localStorage.setItem(KEY, "desktop"); else localStorage.removeItem(KEY); } catch { /* 기억만 안 됨 */ }
    }}>{desktop ? "모바일 화면" : "PC 화면"}</button>
  );
}

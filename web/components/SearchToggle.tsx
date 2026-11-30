"use client";
import { useState } from "react";

/** 휴대폰(860px 이하): 검색 칸을 접어 두고 제목 옆 돋보기로 펼침 (2026-11-30, 첫 화면에서 글이 늦게 보이던 것). 컴퓨터에서는 안 보임. */
export default function SearchToggle({ target, initiallyOpen }: { target: string; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <button type="button" className="search-tg" aria-label="검색" aria-controls={target} aria-expanded={open}
      onClick={() => {
        const next = !open;
        setOpen(next);
        const form = document.getElementById(target);
        form?.classList.toggle("open", next);
        if (next) form?.querySelector<HTMLInputElement>("input[name=q]")?.focus();
      }}>
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12.6 12.6 17 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
    </button>
  );
}

"use client";
// 사람 확인(Cloudflare Turnstile) 공용 훅 (2026-12-01). 토큰은 한 번만 쓸 수 있으므로 보낸 뒤 reset().
// Window.turnstile 타입은 CommentForm.tsx에 선언돼 있음.
import { useEffect, useRef } from "react";

export function useTurnstile(siteKey: string, on = true) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | undefined>(undefined);
  const token = useRef("");
  useEffect(() => {
    if (!on || !siteKey || !box.current) return;
    const mount = () => {
      if (window.turnstile && box.current && !id.current) {
        id.current = window.turnstile.render(box.current, { sitekey: siteKey, callback: (t) => (token.current = t) });
      }
    };
    if (window.turnstile) return mount();
    const old = document.querySelector<HTMLScriptElement>('script[src^="https://challenges.cloudflare.com/turnstile/"]');
    if (old) { old.addEventListener("load", mount); return () => old.removeEventListener("load", mount); }
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    s.onload = mount;
    document.head.appendChild(s);
  }, [siteKey, on]);
  return {
    box,
    take: () => token.current,
    reset: () => { token.current = ""; if (window.turnstile && id.current) window.turnstile.reset(id.current); },
  };
}

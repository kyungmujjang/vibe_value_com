"use client";
// 글을 열면 조회수 1 (2026-12-02 사용자). 화면이 실제로 열렸을 때만 — 링크 미리 불러오기로는 안 셈.
import { useEffect } from "react";

export default function ViewPing({ id }: { id: number }) {
  useEffect(() => { fetch(`/api/posts/${id}/view`, { method: "POST", keepalive: true }).catch(() => {}); }, [id]);
  return null;
}

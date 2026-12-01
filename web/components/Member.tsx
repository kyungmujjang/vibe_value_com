"use client";
// 로그인한 회원인지 (2026-12-01): 루트 레이아웃이 이미 알고 있는 값을 왼쪽 게시판 목록에 넘김 — "내 게시물" 묶음은 회원에게만.
import { createContext, useContext } from "react";

const MemberCtx = createContext(false);
export function MemberProvider({ member, children }: { member: boolean; children: React.ReactNode }) {
  return <MemberCtx.Provider value={member}>{children}</MemberCtx.Provider>;
}
export const useMember = () => useContext(MemberCtx);

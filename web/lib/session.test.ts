import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { checkNickname, enabledProviders, isProvider, jwtExp, makePkce, needsRefresh, safeNext, sameOrigin } from "./session.ts";

test("PKCE: challenge = sha256(verifier) base64url", () => {
  const { verifier, challenge } = makePkce();
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  const want = createHash("sha256").update(verifier).digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  assert.equal(challenge, want);
  assert.notEqual(makePkce().verifier, verifier);
});

test("돌아갈 곳은 우리 사이트 안 경로만", () => {
  assert.equal(safeNext("/write"), "/write");
  for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/auth/callback", "/a\r\nSet-Cookie: x", 3, undefined])
    assert.equal(safeNext(bad), "/");
});

test("공급자는 세 개만", () => {
  assert.ok(isProvider("github") && isProvider("kakao") && isProvider("google"));
  assert.ok(!isProvider("naver") && !isProvider("__proto__") && !isProvider("toString"));
});

test("토큰 만료 확인 (서명 검사는 Supabase가)", () => {
  const tok = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;
  assert.equal(jwtExp(tok(123)), 123);
  assert.equal(jwtExp("garbage"), 0);
  assert.equal(needsRefresh(tok(1000), 900), false);
  assert.equal(needsRefresh(tok(1000), 950), true);
  assert.equal(needsRefresh(undefined), true);
});

test("닉네임 규칙", () => {
  assert.deepEqual(checkNickname(" 냥코딩 "), { ok: true, value: "냥코딩" });
  for (const bad of ["a", "가".repeat(13), "냥 코딩", "운영자1", "손님", "<b>", 5]) assert.equal(checkNickname(bad).ok, false, String(bad));
});

test("POST는 같은 사이트에서 온 것만", () => {
  assert.ok(sameOrigin("https://vibel.kr", "vibel.kr"));
  assert.ok(!sameOrigin("https://evil.com", "vibel.kr"));
  assert.ok(!sameOrigin(null, "vibel.kr"));
  assert.ok(!sameOrigin("not a url", "vibel.kr"));
});

import { validatePost } from "./post.ts";
test("글 검사: 말머리·제목·내용, [점수]는 일반 글쓰기에서 막힘", () => {
  assert.deepEqual(validatePost({ head: "질문", title: "  RLS  켜면 ​안 써짐 ", body: "a\r\nb" }),
    { ok: true, value: { head: "질문", title: "RLS 켜면 안 써짐", body: "a\nb", noticeBoard: null } });
  assert.equal(validatePost({ head: "점수", title: "t", body: "b" }).ok, false);
  assert.equal(validatePost({ head: "공지", title: "t", body: "b" }).ok, false); // 공지는 운영자만
  assert.equal(validatePost({ head: "공지", title: "t", body: "b" }, { admin: true }).ok, true);
  assert.equal(validatePost({ head: "협업", title: "t", body: "b" }).ok, true);
  // 게시판마다 공지 (2026-12-02): 공지 글만 걸 곳을 가짐, 모르는 게시판은 거절
  const nb = (x: unknown) => { const r = validatePost({ head: "공지", title: "t", body: "b", noticeBoard: x }, { admin: true }); return r.ok ? r.value.noticeBoard : "거절"; };
  assert.equal(nb("자유"), "자유");
  assert.equal(nb("앱"), "앱");
  assert.equal(nb(""), null);
  assert.equal(nb("공지"), "거절");
  const notNotice = validatePost({ head: "자유", title: "t", body: "b", noticeBoard: "질문" });
  assert.equal(notNotice.ok && notNotice.value.noticeBoard, null);
  assert.equal(validatePost({ head: "자유", title: "", body: "b" }).ok, false);
  assert.equal(validatePost({ head: "자유", title: "가".repeat(81), body: "b" }).ok, false);
  assert.equal(validatePost({ head: "자유", title: "t", body: "가".repeat(10001) }).ok, false);
});

import { isLoginPath } from "./session.ts";
test("로그인 꺼짐일 때 닫는 주소", () => {
  for (const p of ["/login", "/write", "/onboarding", "/auth/login", "/auth/callback", "/api/posts", "/api/profile"]) assert.ok(isLoginPath(p), p);
  for (const p of ["/", "/score", "/p/1", "/privacy", "/api/score", "/api/comments", "/authors", "/writer"]) assert.ok(!isLoginPath(p), p);
});

import { checkReport, cleanQuery } from "./post.ts";
test("검색어: DB 질의 문법 글자 제거·30자", () => {
  assert.equal(cleanQuery("RLS 켜기"), "RLS 켜기");
  assert.equal(cleanQuery("a,b).or(c.eq.1*"), "a b or c eq 1");
  assert.equal(cleanQuery("x".repeat(40)).length, 30);
  assert.equal(cleanQuery("*,()"), "");
  assert.equal(cleanQuery(5), "");
});
test("신고 검사: 대상·번호·사유 목록", () => {
  assert.deepEqual(checkReport({ target: "comment", targetId: "3", reason: "스팸·광고" }), { ok: true, value: { target: "comment", targetId: 3, reason: "스팸·광고" } });
  for (const bad of [{ target: "user", targetId: 1, reason: "기타" }, { target: "post", targetId: -1, reason: "기타" }, { target: "post", targetId: 1, reason: "그냥" }])
    assert.equal(checkReport(bad).ok, false);
});

test("켤 공급자: 기본 GitHub만, 모르는 이름·중복은 버림", () => {
  assert.deepEqual(enabledProviders(undefined), ["github"]);
  assert.deepEqual(enabledProviders("github, Kakao,google,naver,kakao,__proto__"), ["github", "kakao", "google"]);
  assert.deepEqual(enabledProviders(""), []);
});

test("가입 동의는 셋 다 true여야", async () => {
  const { checkAgree } = await import("./session.ts");
  assert.ok(checkAgree({ terms: true, privacy: true, age: true }));
  for (const bad of [{ terms: true, privacy: true }, { terms: true, privacy: true, age: "true" }, null, undefined, "yes"]) assert.equal(checkAgree(bad), false);
});

test("글쓰기 주소", async () => {
  const { isWritePath, isLoginPath } = await import("./session.ts");
  assert.ok(isWritePath("/write") && isWritePath("/api/posts") && !isWritePath("/writer") && !isWritePath("/login"));
  assert.ok(isWritePath("/apps/new") && isWritePath("/api/apps") && !isWritePath("/apps") && !isWritePath("/apps/newbie"));
  assert.ok(isWritePath("/p/12/edit") && !isWritePath("/p/12"));
  assert.ok(isLoginPath("/signup") && isLoginPath("/onboarding"));
});


import { cleanNick } from "./post.ts";
import { nextNickChange } from "./session.ts";
test("작성자 검색어: 닉네임 글자만 12자", () => {
  assert.equal(cleanNick("밤샘_dev1"), "밤샘_dev1");
  assert.equal(cleanNick("a*b,c).or("), "abcor");
  assert.equal(cleanNick("가".repeat(20)).length, 12);
  assert.equal(cleanNick(3), "");
});
test("닉네임 바꾸기: 30일 안이면 다음 날짜, 아니면 null", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  assert.equal(nextNickChange(null, now), null);
  assert.equal(nextNickChange("2026-11-30T00:00:00Z", now), Date.parse("2026-12-30T00:00:00Z"));
  assert.equal(nextNickChange("2026-10-01T00:00:00Z", now), null);
  assert.equal(nextNickChange("엉터리", now), null);
});

import { checkEmail, isPasswordPath, passwordProblem } from "./session.ts";
test("이메일 형식: 흔한 꼴만, 소문자로", () => {
  assert.equal(checkEmail(" Kim@Example.COM "), "kim@example.com");
  assert.equal(checkEmail("no-at.example.com"), null);
  assert.equal(checkEmail("a@b"), null);
  assert.equal(checkEmail("a b@c.com"), null);
  assert.equal(checkEmail(5), null);
});
test("비밀번호: 8자 이상·영문+숫자·72바이트·이메일 앞부분 금지", () => {
  assert.equal(passwordProblem("abc12345"), null);
  assert.ok(passwordProblem("abc123"));
  assert.ok(passwordProblem("abcdefgh"));
  assert.ok(passwordProblem("12345678"));
  assert.ok(passwordProblem("a1" + "가".repeat(30)));
  assert.ok(passwordProblem("vibelover99", "vibelover@x.com"));
  assert.equal(passwordProblem("zz99xxyyqq", "ab@x.com"), null);
});
test("비밀번호 스위치가 닫는 주소", () => {
  assert.ok(isPasswordPath("/forgot"));
  assert.ok(isPasswordPath("/reset"));
  assert.ok(isPasswordPath("/api/auth/email/login"));
  assert.ok(isPasswordPath("/api/auth/password"));
  assert.ok(!isPasswordPath("/api/auth/unlink"));
  assert.ok(!isPasswordPath("/login"));
});

import { checkNotice } from "./noticeText.ts";
test("알림 띠: 120자·한 줄, 링크는 우리 사이트 안 주소만", () => {
  assert.deepEqual(checkNotice(" 점검\n12/3 ", "/p/9"), { text: "점검 12/3", link: "/p/9" });
  assert.deepEqual(checkNotice("공지", ""), { text: "공지", link: null });
  assert.equal(checkNotice("가".repeat(121), ""), null);
  assert.equal(checkNotice("공지", "https://evil.example"), null);
  assert.equal(checkNotice("공지", "//evil.example"), null);
  assert.equal(checkNotice("공지", "/p/1\"onmouseover"), null);
});

import { adminSignupAllowed, isAdminEmail } from "./session.ts";
test("운영자 닉네임: 운영자 이메일 계정만, 그때는 막힌 말도 허용 (2026-12-02)", () => {
  process.env.ADMIN_NICKNAMES = "운영자";
  process.env.ADMIN_EMAILS = "Boss@Example.com";
  assert.equal(isAdminEmail("boss@example.com"), true);
  assert.equal(isAdminEmail("other@example.com"), false);
  assert.equal(adminSignupAllowed("운영자", "boss@example.com"), true);
  assert.equal(adminSignupAllowed("운영자", "other@example.com"), false);   // 남이 먼저 "운영자"로 가입 못 함
  assert.equal(adminSignupAllowed("코딩곰", "other@example.com"), true);
  assert.equal(checkNickname("운영자").ok, false);
  assert.equal(checkNickname("운영자", true).ok, true);
  delete process.env.ADMIN_NICKNAMES; delete process.env.ADMIN_EMAILS;
});

import { maskComment, maskPost } from "./hiddenMask.ts";
test("숨긴 글·댓글: 쓴 사람·운영자만 내용, 나머지는 비움 (2026-12-02)", () => {
  const p = { id: 1, title: "제목", body: "본문", images: ["a.webp"], author_id: "u1", deleted_at: "2026-12-02T00:00:00Z" };
  const other = maskPost(p, { id: "u2" });
  assert.equal(other.hidden, true); assert.equal(other.title, ""); assert.equal(other.body, ""); assert.deepEqual(other.images, []);
  assert.ok(!("deleted_at" in other));
  assert.equal(maskPost(p, {}).title, "");                       // 손님
  assert.equal(maskPost(p, { id: "u1" }).title, "제목");          // 쓴 사람
  assert.equal(maskPost(p, { admin: true }).body, "본문");        // 운영자
  const shown = maskPost({ ...p, deleted_at: null }, { id: "u2" });
  assert.equal(shown.hidden, false); assert.equal(shown.title, "제목");
  const c = { id: 9, author_id: null, body: "손님 댓글", deleted_at: "2026-12-02T00:00:00Z" };
  assert.equal(maskComment(c, { id: "u1" }).body, "");            // 손님 댓글은 계정이 없어 운영자만
  assert.equal(maskComment(c, { admin: true }).body, "손님 댓글");
});

import { banUntil, banUntilLabel, isBanPeriod, isBanReason } from "./banText.ts";
test("이용 정지 기간·표시 (2026-12-02)", () => {
  const now = Date.parse("2026-12-02T05:00:00Z"); // 한국 14:00
  assert.equal(banUntil("30m", now), "2026-12-02T05:30:00.000Z");
  assert.equal(banUntil("1d", now), "2026-12-03T05:00:00.000Z");
  assert.equal(banUntil("30d", now), "2027-01-01T05:00:00.000Z");
  assert.equal(banUntil("forever", now), null);
  assert.equal(banUntilLabel("2026-12-03T05:00:00.000Z"), "12월 3일 14:00까지");
  assert.equal(banUntilLabel(null), "영구");
  assert.ok(isBanPeriod("1d") && !isBanPeriod("2d") && !isBanPeriod("toString"));
  assert.ok(isBanReason("사칭") && !isBanReason("그냥"));
});

test("인기글 점수 = 추천 + 조회수÷20, 10점 이상", async () => {
  const { hotScore, HOT_MIN } = await import("./post.ts");
  assert.equal(hotScore(10, 0), 10);
  assert.equal(hotScore(0, 200), 10);
  assert.ok(hotScore(5, 100) >= HOT_MIN);
  assert.ok(hotScore(4, 100) < HOT_MIN);
});

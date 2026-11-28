import { test } from "node:test";
import assert from "node:assert/strict";
import { clientIp, hashIp, hashPassword, anonTag, validateAnonComment, verifyPassword } from "./comment.ts";

test("비회원 댓글: 기본 닉네임 ㅇㅇ, 앞뒤 공백·제어 문자 제거", () => {
  const r = validateAnonComment({ nick: "  ", password: "1234", body: " 좋네요​ " });
  assert.deepEqual(r, { ok: true, value: { nick: "ㅇㅇ", password: "1234", body: "좋네요" } });
});

for (const body of ["https://evil.example", "www.phish.kr 들어가봐", "free-coin.xyz 로 와", "내 앱 my-app.vercel.app"]) {
  test(`비회원 링크 막음: ${body}`, () => {
    const r = validateAnonComment({ password: "1234", body });
    assert.equal(r.ok, false);
    assert.equal((r as { error: string }).error, "링크는 회원만");
  });
}

test("파일 이름·버전 글자는 링크로 안 봄", () => {
  assert.equal(validateAnonComment({ password: "1234", body: "vercel.json에 헤더 넣으면 됨 v1.2.3" }).ok, true);
});

test("빈 댓글·긴 댓글·짧은 비밀번호·예약 닉네임 거절", () => {
  assert.equal(validateAnonComment({ password: "1234", body: "   " }).ok, false);
  assert.equal(validateAnonComment({ password: "1234", body: "가".repeat(401) }).ok, false);
  assert.equal(validateAnonComment({ password: "12", body: "ㅎㅇ" }).ok, false);
  assert.equal(validateAnonComment({ nick: "VIBEL운영자", password: "1234", body: "ㅎㅇ" }).ok, false);
  assert.equal(validateAnonComment({ nick: 3 as unknown, password: "1234", body: "ㅎㅇ" }).ok, true);
});

test("비밀번호 해시: 같은 비번도 매번 다른 값, 확인은 됨", () => {
  const a = hashPassword("pw1234"), b = hashPassword("pw1234");
  assert.notEqual(a, b);
  assert.ok(!a.includes("pw1234"));
  assert.equal(verifyPassword("pw1234", a), true);
  assert.equal(verifyPassword("pw12345", a), false);
  assert.equal(verifyPassword("pw1234", "garbage"), false);
});

test("IP 해시와 식별 꼬리 (원본·앞자리는 남기지 않음)", () => {
  const h = hashIp("121.134.5.6", "salt");
  const tag = anonTag(h);
  assert.match(tag, /^[0-9a-f]{4}$/);
  assert.equal(tag, anonTag(h));                               // 같은 사람 = 같은 꼬리
  assert.notEqual(tag, anonTag(hashIp("121.134.5.7", "salt")));
  assert.ok(!h.startsWith(tag));                               // 내부 열쇠(IP 해시) 앞부분을 그대로 드러내지 않음
  assert.equal(h.length, 64);
  assert.ok(!h.includes("121"));
  assert.notEqual(h, hashIp("121.134.5.6", "other-salt"));
});

test("접속 IP는 Vercel 머리글 먼저", () => {
  const headers: Record<string, string> = { "x-forwarded-for": "6.6.6.6, 1.1.1.1", "x-vercel-forwarded-for": "9.9.9.9" };
  assert.equal(clientIp((n) => headers[n] ?? null), "9.9.9.9");
  assert.equal(clientIp((n) => (n === "x-forwarded-for" ? "5.5.5.5, 1.1.1.1" : null)), "5.5.5.5");
});

import { shortTime } from "./time.ts";
test("시간 표시: 오늘은 시:분, 아니면 월.일 (한국 시간)", () => {
  const now = new Date("2026-11-27T13:00:00Z"); // 한국 22:00
  assert.equal(shortTime("2026-11-27T12:09:00Z", now), "21:09");
  assert.equal(shortTime("2026-11-25T03:00:00Z", now), "11.25");
});

import { checkPassword, validateEditBody } from "./comment.ts";
test("댓글 수정: 새 댓글과 같은 규칙 (링크·길이·빈 글)", () => {
  assert.deepEqual(validateEditBody("  고침​ "), { ok: true, value: "고침" });
  assert.equal(validateEditBody("https://evil.example").ok, false);
  assert.equal(validateEditBody("가".repeat(401)).ok, false);
  assert.equal(validateEditBody("   ").ok, false);
  assert.equal(validateEditBody(5).ok, false);
});
test("수정·삭제 비밀번호 형식", () => {
  assert.equal(checkPassword("1234"), "1234");
  for (const bad of ["123", "x".repeat(65), 1234, undefined]) assert.equal(checkPassword(bad), null);
});

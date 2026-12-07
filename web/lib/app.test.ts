import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanAppUrl, imageUrl, sniffImage, validateApp } from "./app.ts";

const ok = { name: "가계부", tagline: "한 줄", category: "금융", body: "설명", url: "" };

test("앱 입력 검사", () => {
  const r = validateApp(ok);
  assert.ok(r.ok && r.value.url === null && r.value.category === "금융");
  assert.equal(validateApp({ ...ok, category: "도박" }).ok, false);
  assert.equal(validateApp({ ...ok, name: "가".repeat(31) }).ok, false);
  assert.equal(validateApp({ ...ok, tagline: "" }).ok, false);
  assert.equal(validateApp({ ...ok, body: "x".repeat(3001) }).ok, false);
  const t = validateApp({ ...ok, name: " 가‮계\n부 " });
  assert.ok(t.ok && t.value.name === "가계 부");
});

test("앱 주소는 https 공개 주소만", () => {
  assert.equal(cleanAppUrl("my-app.vercel.app"), "https://my-app.vercel.app/");
  assert.equal(cleanAppUrl("https://a.kr/x?y=1"), "https://a.kr/x?y=1");
  for (const bad of ["http://a.kr", "javascript:alert(1)", "https://localhost", "https://127.0.0.1", "https://u:p@a.kr", "https://a.kr:8080", "https://x.local", "https://intranet"])
    assert.equal(cleanAppUrl(bad), false, bad);
  assert.equal(cleanAppUrl(""), null);
});

test("그림 주소는 저장소 경로 모양만", () => {
  assert.equal(imageUrl("https://s.co", "ab12/icon.webp"), "https://s.co/storage/v1/object/public/app-images/ab12/icon.webp");
  assert.equal(imageUrl("https://s.co", "../x.webp"), null);
  assert.equal(imageUrl("https://s.co", "a.svg"), null);
});

test("그림 형식은 첫 바이트로", () => {
  assert.equal(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
  assert.equal(sniffImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "webp");
  assert.equal(sniffImage(new TextEncoder().encode("<svg xmlns=")), null);
  assert.equal(sniffImage(new TextEncoder().encode("GIF89a")), null);
});

test("플랫폼: 주소로 짐작, 허용 값만·정해진 순서 (2026-12-07)", async () => {
  const { guessPlatforms, cleanPlatforms, validateApp } = await import("./app.ts");
  assert.deepEqual(guessPlatforms("https://apps.apple.com/kr/app/x/id1"), ["iOS"]);
  assert.deepEqual(guessPlatforms("play.google.com/store/apps/details?id=a"), ["Android"]);
  assert.deepEqual(guessPlatforms("https://chromewebstore.google.com/detail/x"), ["크롬 확장"]);
  assert.deepEqual(guessPlatforms("myapp.vercel.app"), ["웹"]);
  assert.deepEqual(guessPlatforms(""), []);
  assert.deepEqual(cleanPlatforms('["Android","웹","해킹","웹"]'), ["웹", "Android"]);
  assert.deepEqual(cleanPlatforms("깨진 값"), []);
  const v = validateApp({ name: "a", tagline: "b", category: "게임", body: "c", platforms: '["iOS"]' });
  assert.ok(v.ok && v.value.platforms.length === 1 && v.value.platforms[0] === "iOS");
});

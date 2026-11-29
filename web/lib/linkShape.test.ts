import { test } from "node:test";
import assert from "node:assert/strict";
import { privateIp, shapeProblem } from "./linkShape.ts";

test("내부망·사설 주소", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0"])
    assert.ok(privateIp(ip), ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.ok(!privateIp(ip), ip);
});

test("링크 모양", () => {
  assert.equal(shapeProblem(new URL("https://my-app.vercel.app/")), null);
  assert.match(shapeProblem(new URL("http://a.kr"))!, /https/);
  assert.match(shapeProblem(new URL("https://bit.ly/x"))!, /단축/);
  assert.match(shapeProblem(new URL("https://www.naver.me/x"))!, /단축/);
  assert.match(shapeProblem(new URL("https://a.kr/setup.exe"))!, /내려받/);
  assert.match(shapeProblem(new URL("https://a.kr/app.APK"))!, /내려받/);
});

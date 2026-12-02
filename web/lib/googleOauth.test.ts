import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { GOOGLE_CALLBACK, googleAuthorizeUrl, googleDirect, makeGoogleState, stateMatches } from "./googleOauth.ts";

test("구글 직접 받기: 키 둘 다 + 대표 주소일 때만", () => {
  const env = { id: "x.apps.googleusercontent.com", secret: "s" };
  assert.equal(googleDirect("www.vibellonia.com", env), true);
  assert.equal(googleDirect("WWW.VIBELLONIA.COM", env), true);
  assert.equal(googleDirect("vibe-value-com.vercel.app", env), false);
  assert.equal(googleDirect("localhost:3000", env), false);
  assert.equal(googleDirect("www.vibellonia.com", { id: env.id }), false);
  assert.equal(googleDirect(null, env), false);
});

test("구글 state·nonce: 구글엔 nonce의 sha256 hex, 돌아올 곳은 우리 주소", () => {
  const g = makeGoogleState();
  assert.equal(g.nonceHash, createHash("sha256").update(g.nonce).digest("hex"));
  assert.notEqual(g.state, makeGoogleState().state);
  const u = new URL(googleAuthorizeUrl("cid", g.state, g.nonceHash));
  assert.equal(u.origin, "https://accounts.google.com");
  assert.equal(u.searchParams.get("redirect_uri"), GOOGLE_CALLBACK);
  assert.equal(u.searchParams.get("nonce"), g.nonceHash);
  assert.equal(u.searchParams.get("state"), g.state);
  assert.equal(u.searchParams.get("response_type"), "code");
});

test("state 비교: 쿠키와 같을 때만", () => {
  const s = makeGoogleState().state;
  assert.equal(stateMatches(s, s), true);
  assert.equal(stateMatches(s + "x", s), false);
  assert.equal(stateMatches(null, s), false);
  assert.equal(stateMatches("", ""), false);
  assert.equal(stateMatches("short", "short"), false);
  assert.equal(stateMatches(s, undefined), false);
});

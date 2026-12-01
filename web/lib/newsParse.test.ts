import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDate, parseFeed } from "./newsParse.ts";

test("AI타임스 RSS: 제목·링크·한국 시간", () => {
  const xml = `<rss><channel><item><title>커서 &amp; 그록</title><link>https://www.aitimes.com/news/articleView.html?idxno=1</link>
    <description><![CDATA[본문은 안 가져옴]]></description><pubDate>2026-12-01 13:07:16</pubDate></item></channel></rss>`;
  const [n] = parseFeed(xml, "aitimes");
  assert.deepEqual(n, { source: "aitimes", title: "커서 & 그록", url: "https://www.aitimes.com/news/articleView.html?idxno=1", at: "2026-12-01T04:07:16.000Z" });
});

test("긱뉴스 Atom: alternate 링크, utm 지움", () => {
  const xml = `<feed><entry><title><![CDATA[제목 [pdf]]]></title>
    <link rel='alternate' type='text/html' href='https://news.hada.io/topic?id=38174&amp;utm_source=geeknews&amp;utm_medium=rss' />
    <published>2026-12-01T11:36:49+09:00</published></entry></feed>`;
  const [n] = parseFeed(xml, "geeknews");
  assert.equal(n.url, "https://news.hada.io/topic?id=38174");
  assert.equal(n.title, "제목 [pdf]");
});

test("다른 사이트·http·javascript 링크는 버림", () => {
  const bad = ["https://evil.example/x", "http://www.aitimes.com/x", "javascript:alert(1)"].map(
    (l) => `<item><title>t</title><link>${l}</link><pubDate>2026-12-01 13:07:16</pubDate></item>`).join("");
  assert.equal(parseFeed(`<rss>${bad}</rss>`, "aitimes").length, 0);
});

test("제목 태그·제어 문자 지움, 날짜 못 읽으면 버림", () => {
  const xml = `<rss><item><title>&lt;b&gt;굵게&lt;/b&gt;\u0007</title><link>https://www.aitimes.com/a</link><pubDate>어제</pubDate></item>
    <item><title><![CDATA[<img src=x onerror=1>안녕]]></title><link>https://www.aitimes.com/b</link><pubDate>2026-12-01 10:00:00</pubDate></item></rss>`;
  const items = parseFeed(xml, "aitimes");
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "안녕");
  assert.equal(parseDate("Mon, 01 Dec 2026 02:00:00 GMT"), "2026-12-01T02:00:00.000Z");
});

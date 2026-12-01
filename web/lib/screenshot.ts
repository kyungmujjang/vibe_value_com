// 성적표의 "첫 화면" 사진 (2026-12-01 사용자 결정): 그 주소를 서버의 헤드리스 크롬으로 한 번 열어 휴대폰 크기 첫 화면만 찍음. 서버 전용.
// - 사진은 요청한 사람에게만 바로 돌려주고 저장하지 않음 (프로젝트에 올릴 때만 사용자가 사진으로 올림).
// - 내부망 막기: 크롬이 보내는 모든 요청을 가로채 주소를 DNS로 풀어 사설·내부 주소면 끊음. http(s) 말고는 다 끊음.
//   한계: 크롬이 실제로 연결할 때 다시 푸는 주소까지는 못 묶음(DNS 재바인딩) — 서버리스(Vercel)라 닿을 내부망이 거의 없음.
// - 입력칸에 글 쓰기·클릭·스크롤 안 함. 내려받기·팝업·알림 창 막음. 최대 12초.
// - 같은 화면에서 문서 폭도 잼 (2026-12-01, 무료 23번 "휴대폰 화면"): 기기 폭 390보다 넓으면 가로로 넘침. 요청을 더 보내지 않음.
import "server-only";
import { lookup } from "node:dns/promises";
import { privateIp } from "./linkShape.ts";

const W = 390, H = 844; // iPhone 13 화면
const LOCAL_CHROME = process.env.CHROME_PATH || "/opt/pw-browsers/chromium";

async function hostOk(host: string, memo: Map<string, boolean>): Promise<boolean> {
  if (memo.has(host)) return memo.get(host)!;
  let ok = false;
  try {
    const list = await lookup(host, { all: true });
    ok = list.length > 0 && !list.some((a) => privateIp(a.address));
  } catch { ok = false; }
  memo.set(host, ok);
  return ok;
}

async function launch() {
  const puppeteer = (await import("puppeteer-core")).default;
  if (process.env.VERCEL) {
    const chromium = (await import("@sparticuz/chromium")).default;
    return puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
  }
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  return puppeteer.launch({
    executablePath: LOCAL_CHROME, headless: true,
    args: ["--no-sandbox", ...(proxy ? [`--proxy-server=${proxy}`, "--ignore-certificate-errors"] : [])], // 개발 환경(프록시)만
  });
}

export const DEVICE_WIDTH = W;
export type FirstScreen = { img: Buffer; width: number | null };

/** 첫 화면 JPEG + 문서 폭(못 재면 null). 못 찍으면 null (성적표는 그대로). */
export async function shootFirstScreen(url: string): Promise<FirstScreen | null> {
  const u = new URL(url);
  if (u.protocol !== "https:") return null;
  const memo = new Map<string, boolean>();
  if (!(await hostOk(u.hostname, memo))) return null;
  let browser: Awaited<ReturnType<typeof launch>> | null = null;
  const timer = setTimeout(() => { browser?.close().catch(() => undefined); }, 12_000);
  try {
    browser = await launch();
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.setUserAgent({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1 VIBEL-shot" });
    await page.setRequestInterception(true);
    page.on("request", async (r) => {
      try {
        const ru = new URL(r.url());
        if (ru.protocol === "data:" || ru.protocol === "blob:") return r.continue();
        if ((ru.protocol !== "https:" && ru.protocol !== "http:") || !(await hostOk(ru.hostname, memo))) return r.abort();
        return r.continue();
      } catch { return r.abort().catch(() => undefined); }
    });
    page.on("dialog", (d) => d.dismiss().catch(() => undefined));
    await page.goto(url, { waitUntil: "load", timeout: 9_000 }).catch(() => undefined); // load가 늦어도 그때까지 그려진 것을 찍음
    await new Promise((r) => setTimeout(r, 1_200));
    const shot = await page.screenshot({ type: "jpeg", quality: 72, clip: { x: 0, y: 0, width: W, height: H } });
    // 문서 폭 (scanner/checks/check_23_mobile.py와 같은 기준: scrollWidth를 기기 폭과 비교). 첫 화면이 안 열렸으면 재지 않음
    const opened = /^https?:/.test(page.url());
    const width = opened ? await page.evaluate(() => document.documentElement.scrollWidth).catch(() => null) : null;
    return { img: Buffer.from(shot), width: typeof width === "number" && Number.isFinite(width) ? Math.round(width) : null };
  } catch (e) {
    // 실패 이유만 서버 로그에 (주소·화면 내용은 안 남김) — Vercel 로그에서 "shot:" 줄로 확인
    console.error("shot:", e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : "unknown");
    return null;
  } finally {
    clearTimeout(timer);
    await browser?.close().catch(() => undefined);
  }
}

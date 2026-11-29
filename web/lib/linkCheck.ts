// 앱 링크 안전 확인 (2026-11-29). 등록할 때 + 매일 다시. 안전 "보증"이 아니라 흔한 위험 모양만 거름.
// - 단축 주소 거절 (최종 목적지를 숨김)
// - 실제로 열어 넘김(redirect)을 최대 5번 따라가며: 내부망·사설 주소 거절(SSRF), https 아님 거절, 바로 내려받기(실행·설치 파일) 거절
// - Google Web Risk (환경 변수 WEB_RISK_KEY가 있을 때만): 알려진 피싱·악성코드 주소 거절
// 본문은 받지 않음(머리글만 보고 끊음). 요청마다 5초.
import "server-only";
import { lookup } from "node:dns/promises";

import { DOWNLOAD_TYPE, privateIp, shapeProblem, type LinkVerdict } from "./linkShape";

async function webRisk(url: string): Promise<boolean | null> {
  const key = process.env.WEB_RISK_KEY;
  if (!key) return null;
  const q = new URLSearchParams({ uri: url, key });
  for (const t of ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"]) q.append("threatTypes", t);
  try {
    const r = await fetch(`https://webrisk.googleapis.com/v1/uris:search?${q}`, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!r.ok) return null;
    const j = (await r.json()) as { threat?: unknown };
    return Boolean(j.threat);
  } catch { return null; }
}

/** 링크 확인. 실패 이유는 짧은 꼴(등록 화면에 그대로 보임). */
export async function checkLink(raw: string): Promise<LinkVerdict> {
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, reason: "주소 형식이 아님" }; }
  for (let hop = 0; hop <= 5; hop++) {
    const bad = shapeProblem(u);
    if (bad) return { ok: false, reason: bad };
    try {
      const addrs = await lookup(u.hostname, { all: true });
      if (!addrs.length || addrs.some((a) => privateIp(a.address))) return { ok: false, reason: "내부망 주소는 안 됨" };
    } catch { return { ok: null, reason: "주소를 찾지 못함" }; }
    let res: Response;
    try {
      res = await fetch(u, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(5000), cache: "no-store",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; VIBEL-link-check)", Accept: "text/html,*/*" } });
    } catch { return { ok: null, reason: "열리지 않음" }; }
    res.body?.cancel().catch(() => undefined); // 본문은 안 받음
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      u = new URL(res.headers.get("location")!, u);
      continue;
    }
    const ctype = res.headers.get("content-type") || "", disp = res.headers.get("content-disposition") || "";
    if (DOWNLOAD_TYPE.test(ctype) || /attachment/i.test(disp)) return { ok: false, reason: "열면 파일이 내려받아지는 주소는 안 됨" };
    if (await webRisk(u.toString())) return { ok: false, reason: "위험 사이트 목록에 있는 주소" };
    return res.status < 400 ? { ok: true, final: u.toString() } : { ok: null, reason: `응답 ${res.status}` };
  }
  return { ok: false, reason: "넘김이 너무 많음" };
}

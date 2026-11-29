// 앱 링크 모양 검사 (순수 함수, 테스트 lib/linkShape.test.ts). 실제 열어 보기는 lib/linkCheck.ts.
import { isIP } from "node:net";

export const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "buff.ly", "ow.ly", "cutt.ly", "rebrand.ly", "me2.do", "han.gl", "vo.la",
  "url.kr", "naver.me", "shorturl.at", "rb.gy", "t.ly", "s.id", "lnkd.in", "tiny.cc", "bitly.com", "short.io", "dub.sh", "v.gd", "qrco.de",
]);
const DOWNLOAD_EXT = /\.(exe|msi|apk|aab|ipa|dmg|pkg|deb|rpm|appimage|jar|bat|cmd|scr|vbs|ps1|sh|zip|rar|7z|tar|gz|iso)$/i;
export const DOWNLOAD_TYPE = /^(application\/(octet-stream|x-msdownload|x-msdos-program|vnd\.android\.package-archive|x-apple-diskimage|zip|x-zip-compressed|x-rar|x-7z-compressed|java-archive|x-sh|x-bat))/i;

export type LinkVerdict = { ok: true; final: string } | { ok: false; reason: string } | { ok: null; reason: string }; // null = 확인 못 함(사이트가 막음 등)

export function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
}

export function shapeProblem(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (u.protocol !== "https:") return "https 주소만";
  if (SHORTENERS.has(host)) return "단축 주소는 안 됨 (원래 주소로)";
  if (DOWNLOAD_EXT.test(u.pathname)) return "바로 내려받는 파일 주소는 안 됨";
  return null;
}


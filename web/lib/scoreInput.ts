// 점검 칸 하나에 들어온 글을 배포 주소 또는 코드로 나눔 (순수 함수, 테스트 lib/scoreInput.test.ts).
// 한 줄 + 띄어쓰기 없음 + 주소 모양 → 주소. 나머지는 코드이고, 점검 서버가 파일 확장자로 규칙을 고르므로 언어를 짐작해 이름을 붙인다.

const URL_LIKE = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i;

export function guessFilename(code: string): string {
  if (/^\s*<(!doctype|html|head|body)\b/i.test(code)) return "index.html";
  if (/^\s*\{\s*"cells"\s*:/.test(code)) return "notebook.ipynb";
  if (/^\s*(def |class |from \w[\w.]* import |import \w[\w.]*\s*$|print\(|if __name__)/m.test(code) && !/[;{]\s*$/m.test(code)) return "main.py";
  return "main.js";
}

// 코드 흔적: 기호·키워드·대입. 하나도 없으면 코드가 아님 ("안녕하세요" 같은 글이 "A"를 받던 것, 2026-11-30)
const CODE_HINT = /[=(){}\[\];<>:]|\b(import|from|def|class|function|const|let|var|return|print|require|export)\b|[A-Za-z0-9_-]{20,}/; // 마지막: 키만 붙여 넣은 경우
// 앱 마켓 주소: 채점하면 마켓 페이지(애플·구글)를 채점하게 됨 — 휴대폰 앱 자체는 볼 수 없음 (2026-12-01)
const STORE = /^(https?:\/\/)?(apps\.apple\.com|itunes\.apple\.com|play\.google\.com|onestore\.co\.kr|m\.onestore\.co\.kr)(\/|$)/i;
const LOCAL = /^(https?:\/\/)?(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?)(:\d+)?(\/|$)/i;

/** 칸에 든 글 → 주소 / 코드 / 입력을 고쳐야 하는 오류(error, 입력칸 아래 짧게). */
export function guessInput(raw: string): { url?: string; code?: string; filename: string; error?: string } | null {
  const t = raw.trim();
  if (!t) return null;
  const oneLine = !/\n/.test(t);
  if (oneLine && STORE.test(t)) return { filename: "", error: "앱 마켓 주소는 채점 안 됨" };
  if (oneLine && LOCAL.test(t)) return { filename: "", error: "localhost 주소는 채점 안 됨" };
  if (!/\s/.test(t) && URL_LIKE.test(t)) {
    const url = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    return { url, filename: "" };
  }
  // 한 줄인데 주소처럼 시작하면(https:// 또는 도메인 모양 + 띄어쓰기) 코드가 아니라 주소 오타
  if (oneLine && (/^https?:\/\//i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?\s/i.test(t))) return { filename: "", error: "주소 형식이 맞지 않음" };
  if (!CODE_HINT.test(t)) return { filename: "", error: "코드나 https 주소만" };
  return { code: raw, filename: guessFilename(raw) };
}

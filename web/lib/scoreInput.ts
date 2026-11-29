// 점검 칸 하나에 들어온 글을 배포 주소 또는 코드로 나눔 (순수 함수, 테스트 lib/scoreInput.test.ts).
// 한 줄 + 띄어쓰기 없음 + 주소 모양 → 주소. 나머지는 코드이고, 점검 서버가 파일 확장자로 규칙을 고르므로 언어를 짐작해 이름을 붙인다.

const URL_LIKE = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i;

export function guessFilename(code: string): string {
  if (/^\s*<(!doctype|html|head|body)\b/i.test(code)) return "index.html";
  if (/^\s*\{\s*"cells"\s*:/.test(code)) return "notebook.ipynb";
  if (/^\s*(def |class |from \w[\w.]* import |import \w[\w.]*\s*$|print\(|if __name__)/m.test(code) && !/[;{]\s*$/m.test(code)) return "main.py";
  return "main.js";
}

export function guessInput(raw: string): { url?: string; code?: string; filename: string } | null {
  const t = raw.trim();
  if (!t) return null;
  if (!/\s/.test(t) && URL_LIKE.test(t)) {
    const url = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    return { url, filename: "" };
  }
  return { code: raw, filename: guessFilename(raw) };
}

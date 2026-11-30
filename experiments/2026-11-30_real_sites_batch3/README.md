# 2026-11-30 등급 신뢰도: 이유 표시 · 실제 사이트 7곳 · Mozilla Observatory 대조

## 바꾼 것
- **등급 옆 이유**: 무료 결과의 `grades[].why`에 빠진 칸 이름만 넣음. B·C·F는 빠진 칸, A는 "S까지 …", S는 비움. 근거·고치는 법은 유료 그대로. 파이썬 `grades.why`와 JS `lib/check/quick.ts`가 같은 값을 냄(대조 7,201개 차이 0).
- **처리방침 규칙 넓힘(⑦)**: 시행일은 개정·수정·최종 변경일, "2025. 3. 1. 시행", "날짜 : 처음 시행", Last updated를 인정. 수집 항목은 "처리하는 정보"·"받는 정보"·"최소 수집"을 인정. 문의처는 "연락처 텔레그램 @…", "이메일: …", Cloudflare가 가린 `[email protected]`을 인정.
- **브라우저 HSTS 미리 등록 도메인**: `.app`·`.dev` 등 최상위 도메인 전체, `github.io`, `firebaseapp.com`. 브라우저가 처음부터 https로만 열기 때문에 http 넘김·HSTS 칸을 채운 것으로 보고 preload 보너스도 줌.
- **CSP**: `<meta http-equiv>` CSP 안의 script-src·default-src도 인정.

## 실제 사이트 7곳 (사용자 예시, 첫 화면·처리방침 읽기만)
| 사이트 | 웹 기본 보안 | 처리방침 | 손 확인 |
|---|---|---|---|
| codinggunghap.com | B (HSTS·끼워 넣기 방지·nosniff 빠짐) | 링크 없음 → 등급 없음 | 머리글 3개 없음 맞음, og:image 없음 맞음 |
| bloomiworld.net | A (S까지 CSP·preload) | S | CSP는 frame-ancestors만 있음 → 맞음 |
| rogue-survivor.netlify.app | B (끼워 넣기 방지·nosniff 빠짐) | 링크 없음 | 맞음 |
| crowndare.onrender.com | 등급 없음 | - | 첫 화면이 404 Not Found(글자뿐) → 판정 안 함 |
| plainfeed.app | A (S까지 끼워 넣기 방지·CSP) | **B → A** (규칙 넓힌 뒤) | 고치기 전엔 "수집 항목 빠짐"이 오탐이었음 |
| hanpanthe.com | S | **B → S** | 고치기 전엔 수집 항목·문의처 둘 다 오탐 |
| narisecurity.blackmallangcow.com | S | S | 맞음 |

규칙 오탐 2곳(plainfeed·hanpanthe 처리방침)을 찾아 고쳤습니다. 모두 자작 정답지로는 드러나지 않던 오류입니다.

## Mozilla Observatory 대조 (③, 16곳 × 5칸)
`observatory_compare.py` → `observatory_compare.json`
- **처음 결과는 70/80 일치**였고, 차이는 두 종류였습니다.
  1. **HSTS 미리 등록 도메인**(workers.dev·.app): 우리 점검기가 http 넘김·HSTS 빠짐으로 봄 → **우리 쪽 오류**. 브라우저는 http로 접속하지 않으므로, 맞후임 C는 실제로는 S가 맞음.
  2. **CSP**: Mozilla는 스크립트를 막지 못하는 CSP(unsafe-inline 등)를 통과로 안 봄. 처음 대조할 때 이 점을 빼고 비교한 **대조 스크립트의 오류**였음.
- **고친 뒤 80/80 일치.** 등급 순서도 대체로 같음(우리 S ↔ A+, 우리 B ↔ C~D).
  - 예외: vibe-value-com.vercel.app은 우리 S, Mozilla B. CSP가 없지만 `.app` preload를 보너스로 인정했기 때문입니다("플랫폼 기본값 인정" 결정에 따름).
- **한계**: 대조 결과를 보고 규칙을 고쳤으므로, 80/80은 같은 사이트로 다시 잰 값입니다. 새 사이트로 다시 재야 진짜 일치율을 알 수 있습니다.
- 이 클라우드 환경에서는 새로 허용한 호스트의 http:// 접속이 DNS에서 막힙니다. 그래서 http 넘김 칸은 배포본 VIBEL 평가 서버로 같은 등급이 나오는지 함께 확인했습니다(7곳 모두 같음).

## 회귀
`python3 -m eval.regress_grades --runs 2`: 48개 대상, 274칸, 불일치 0, 흔들림 0. 바뀐 것은 VIBEL 웹 기본 보안 A→S(.app preload) 한 칸이고, 새 사이트 7곳을 추가했습니다.

## 화면 (휴대폰 390 / 컴퓨터 1280)
`url_matuim-*.png`(고친 뒤 S), `url_coding-*.png`(B · 빠진 칸 3개), `url_bloomi-*.png`(A · S까지), `code-*.png`(키 노출 경보 + F)

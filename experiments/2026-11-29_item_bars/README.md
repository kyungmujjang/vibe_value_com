# 점수 다시 설계: 엑스레이 → 항목별 채움 시안 (2026-11-29)

배경: 무료 주소 점검에서 큰 사이트가 낮게 나옴 (네이버 92 = nosniff 하나, 고파스 77). 원인 = 판정 10개뿐이라 한 개에 7~8점, 퀘이사존·GPTers는 Cloudflare 확인 화면이라 보류.
검토한 안: 등급(A~F, 쏠림 그대로) · Lighthouse(`../2026-11-29_lighthouse_variance`, 탈락) · 엑스레이(`mock.html`, 내 앱엔 새 정보 없음·남의 구멍 공유 통로 → 커뮤니티 기술 카드로 축소 후보) · **항목별 채움**(`bars.html`).

실측 (첫 화면 응답만): 보안 헤더 5종 중 — 네이버 4, vibecode·enghelper·atelier 6/6(6종 기준), ridm·eoltype 1, jaram·liferedux 0. 미리보기 7가지 — 실제 앱 9곳 전부 7/7(몰림), 정답지 1호 2·4호 1.
시안: 맨 위 경보 줄(키·DB = 둘 중 하나) + 채움 막대/칸(헤더·https·미리보기·처리방침·사업자 정보) + 총점 없음 + 공유는 "이번에 채운 칸".
`probe.py`의 기술 감지는 초안 (framer-motion을 Framer로 오탐).

## 항목별 등급 시안 (`grades.html`, 같은 날)
S·A·B·C·F 5단계, 개수가 아니라 단계 기준. 헤더 = 끼워 넣기 방지+nosniff → A, +CSP(default/script-src) → S, 하나 → B, 없음 → C(F 없음).
https = 넘김+HSTS 6개월 → A, +preload → S, 넘김만 → B, https만 → C, 없음 → F. HSTS는 https에만(헤더와 중복 제거). 실측 `hdr.json`.
10곳: 헤더 S2·A2·B1·C5, https S2·A5(네이버 A? — http 넘김 미확인)·B3.
발견: vercel.app은 플랫폼이 preload라 https S가 공짜(정답지 1호·eoltype) → S 기준 재검토. 키 노출 앱에 금색 S가 같이 보임 → 경보 있으면 등급 흐리게.

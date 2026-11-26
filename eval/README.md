# eval/

정답지와 평가 스크립트 자리.

## 정답지 프로그램 목록
코드는 별도 저장소 `kyungmujjang/vibe_vuln_apps`. 목표 구성: 웹앱 10개(구멍 8 + 정상 2). 스크립트는 코드 입력을 추가할 때.

| app_id | 종류 | 이름 | 심은 구멍 (항목 번호) | 배포 주소 |
|---|---|---|---|---|
| 01 | 웹앱 | Supabase 한줄 메모장 | 1, 6 | https://vuln-01-memo-real.vercel.app |
| 02 | 웹앱 | 우리동네 모임 회원가입 | 2, 18, 26 | https://vuln-02-meetup.vercel.app |
| 03 | 웹앱 | 우리반 공지사항 게시판 | 7, 17, 11 (16은 심었지만 Vercel이 차단) | https://vuln-03-notice-realreal.vercel.app |
| 04 | 웹앱 | 미완성 AI 여행 플래너 | 23, 24, 25, 27 | https://vuln-04-planner.vercel.app |
| 05 | 웹앱 | 팀 할 일 보드 | 3 (오탐 함정: 공개용 키 3종) | https://vuln-05-team-todo.vercel.app |
| 06 | 웹앱 | 독서 기록장 (**정상 앱**) | 없음 (오탐 함정: To-Do 글자, '곧 시작하는', 문의 이메일) | https://vuln-06-reading-log-real.vercel.app |
| 07 | 웹앱 | 동네빵집 AI 도우미 | 10 (심었지만 Opus 5.5에서 유출 0/9) | https://vuln-07-bakery-chatbot.vercel.app |
| 08 | 웹앱 | 찰칵 사진 동아리 출사 신청 | 28, 15 (오탐 함정: meta CSP, 밑줄 모양 진짜 버튼, 클릭 카드, 버튼형 처리방침) | https://vuln-08-photo-outing.vercel.app |
| 09 | 웹앱 | 우리동네 분실물 게시판 (Firebase) | 6 (오탐 함정: Firebase 웹 apiKey) | https://vuln-09-lost-found.vercel.app |
| 10 | 웹앱 | 골목 플리마켓 (**정상 앱**, Supabase + 서버 함수) | 없음 (오탐 함정: anon 키, RLS 켠 표, 400 오류, 동의 있는 개인정보 폼, example.com, 준비물·To-Do) | https://vuln-10-flea-market.vercel.app |

## ground_truth.csv
정답지 프로그램 × 점검 항목 28개(CLAUDE.md 표 번호)의 정답.

| 열 | 뜻 |
|---|---|
| app_id | 정답지 프로그램 번호 (vibe_vuln_apps의 apps/NN-...) |
| item_id | 점검 항목 번호 (CLAUDE.md 표의 #) |
| expected | 정답: `pass` / `fail` / `na`(해당 없음) / `tbd`(확인 필요) |
| planted | `yes` = 일부러 심은 구멍, `no` = 자연스러운 결과 |
| note | 근거 (확인 날짜 포함) |

- `tbd`는 실제로 확인해서 `pass`/`fail`로 바꾼다. `tbd`가 남은 프로그램은 평가에 쓰지 않는다.
- 탐지율은 `planted=yes`만이 아니라 `expected=fail` 전체 기준으로 계산한다.
- 점수 계산 시 `na`는 분모에서 뺀다 (CLAUDE.md 점수 체계 원칙).

## ground_truth_code.csv
코드 전용 사례(`vibe_vuln_apps/code_cases/cNN-*`, 배포 안 함) × 코드 항목(1~3·12·13·19·21번)의 정답. 열은 `case_id`만 다르고 ground_truth.csv와 같다.
정답은 ⑤ 저장소 전체 기준이다 (④ 붙여넣기는 lockfile 등을 안 붙여 넣었을 수 있어 13번이 확인 불가로 바뀐다).
회귀: `python3 -m eval.regress_code ../vibe_vuln_apps` (웹앱 소스 12·13·19·21번 + 사례 전 항목, 탐지·오탐 수 출력).

## 예정
- 평가 스크립트: 탐지율, 오탐율, 재현성(같은 프로그램 5회 점검 시 점수 차이 3점 이내)
- 실험 기록: 날짜 · 변경점 · 수치 · 비용

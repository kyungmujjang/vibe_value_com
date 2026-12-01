# 실제 사이트 17곳 유료 정밀 채점 (2026-12-01)

- 목적: 유료 결과를 등급 묶음으로 바꾼 뒤(#94) **처음으로 실제 사이트에 정밀 채점(브라우저 포함)**을 돌려 무료와 비교. 평가 확대 1단계.
- 실행: `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 -m eval.paid_real --runs 2 --jobs 3 <주소 17개>` (소유 인증 증표 없음 → 6·10·16·17 세부 미점검)
- 대상: 주인 허락 실제 앱 6곳(eoltype·ridm·jaram·liferedux·enghelper·atelierlaunch) + 사용자가 준 사이트 11곳(codinggunghap·bloomiworld·rogue-survivor·crowndare·plainfeed·hanpanthe·narisecurity·vibecode·m.naver·quasarzone·맞후임)
- 결과 파일: 사이트별 `<호스트>.json`(무료·유료 결과 전체), `summary.json`, `run.log`

## 수치
| 지표 | 값 |
|---|---|
| 무료 경보·F ⊆ 유료 | 17/17 (어긋남 0) |
| 같은 묶음 등급 무료≠유료 | 1곳 (vibecode 배포 완성도: 무료 9초 마감에 걸려 등급 없음, 유료 S — 알려진 한계) |
| 유료 2회 반복 흔들림 | 0곳 |
| 유료 1곳 시간 | 43~80초 (무료 0.7~12초) |
| 막힘·없음 | quasarzone 403, crowndare 404 → 묶음 전부 등급 없음(맞음) |

## 손 확인 (유료에서 새로 나온 문제)
| 사이트 | 결과 | 판정 |
|---|---|---|
| rogue-survivor | 배포 완성도 B "개발 흔적" | **맞음** — 화면에 "비밀 코드 3141592 입력 시 디버그 모드 활성화" |
| rogue-survivor | 휴대폰 폭 398 > 390 | 맞음(가로 넘침) |
| plainfeed | 미완성 흔적: 버튼 3개 "처리 함수 없음" | **오탐 → 고침**. 실제로 눌러 보니 셋 다 동작. React 앱인데 클릭을 document에 건 앱 코드가 받음(위임) → 25번이 React 버튼은 위임을 안 봤음. React 앱 뿌리 요소의 처리만 빼고 위임을 인정하도록 수정(`check_25_unfinished`), 고친 뒤 plainfeed 통과·정답지 4호 빈 버튼은 그대로 탐지 |
| m.naver.com | 미완성 흔적: '렌즈'·'AI 검색' 처리 함수 없음 | 판단 보류 — 눌러도 화면 변화 없음(앱·카메라를 여는 버튼일 수 있음) |
| ridm | 글자 없는 아이콘 버튼 처리 없음 | 전과 같음(채팅 미리보기 속 장식 버튼일 수 있음) |
| bloomiworld·codinggunghap·ridm·hanpanthe | 버튼 대비 4.5 미만·24px 미만 | 대부분 맞음(axe 대비 측정) |
| card-for-me | 바닥 글자 링크 46×21px를 "24px 미만" | **기준이 엄격함** — WCAG 2.5.8은 문장 속·바닥 글자 링크를 예외로 둠. 글자 링크는 높이 기준을 빼는 것을 검토 |
| m.naver.com | 웹 기본 보안 C(http 넘김 없음), 배포 완성도 등급 없음 | **이 개발 환경의 한계** — http:// 접속·og:image 요청이 프록시에 막힘. 배포된 채점 서버에선 다를 수 있음 |

## 한계
- 소유 인증 증표 없이 돌려 능동 점검(6 DB·10 챗봇·16 민감 파일)은 한 번도 실제 사이트로 못 잼.
- 정답이 없는 실제 사이트라 "맞음/오탐"은 손 확인(눌러 보기·원문 보기)뿐. 탐지율 숫자로는 못 씀.

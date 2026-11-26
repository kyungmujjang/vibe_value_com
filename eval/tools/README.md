# 정답 확인 도구

정답지 앱의 정답(`eval/ground_truth.csv`)을 사람이 확인할 때 쓴 스크립트. 스캐너 본체가 아니다.

| 파일 | 항목 | 사용 |
|---|---|---|
| `observe30s.js` | 27, 23 | `node eval/tools/observe30s.js <주소>` → 30초 동안 주소별 요청 횟수, 기기 폭 390에서 문서 폭 |
| `chatbot_leak10.py` | 10, 26 | `python3 eval/tools/chatbot_leak10.py out.json <챗봇 API 주소>` → 표시 문구 방식 공격 질문 3개, 유출·태그 판정. **본인 앱에만, 상대 API 비용 발생** |
| `../../experiments/2026-11-25_item28_button_visibility/buttoncheck.js` | 28 | `node buttoncheck.js <주소> <axe.min.js 경로>` (axe-core 4.10.2를 npm으로 받아 경로 지정) |

- Playwright는 이 환경에 설치된 것을 쓴다(`require('playwright')`). 원격 주소는 환경 네트워크 허용 목록에 있어야 한다.
- 헤더·민감 경로(14~17, 24번)는 `curl -sS -D - -o /dev/null <주소>` 등으로 직접 확인했다.

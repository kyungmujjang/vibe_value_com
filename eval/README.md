# eval/

정답지와 평가 스크립트 자리.

## ground_truth.csv
취약 앱(정답지) × 점검 항목 20개의 정답. 앱 코드는 별도 저장소 `kyungmujjang/vibe_vuln_apps`.

| 열 | 뜻 |
|---|---|
| app_id | 취약 앱 번호 (vibe_vuln_apps의 apps/NN-...) |
| item_id | 점검 항목 번호 (CLAUDE.md 표의 #) |
| expected | 정답: `pass` / `fail` / `na`(해당 없음) / `tbd`(배포 후 확인 필요) |
| planted | `yes` = 일부러 심은 구멍, `no` = 자연스러운 결과 |
| note | 근거 |

- `tbd`는 배포 후 실제로 확인해서 `pass`/`fail`로 바꾼다. `tbd`가 남은 앱은 평가에 쓰지 않는다.
- 탐지율은 `planted=yes`만이 아니라 `expected=fail` 전체 기준으로 계산한다.

## 예정
- 평가 스크립트: 탐지율, 오탐율, 재현성(같은 앱 5회 점검 시 점수 차이 3점 이내)
- 실험 기록: 날짜 · 변경점 · 수치 · 비용

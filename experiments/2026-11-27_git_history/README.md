# 2026-11-27 4번 git 기록 속 비밀값 (정밀 점검)

## 무엇을 만들었나
- `scanner/git_history.py`: `.git`의 객체·묶음(pack)·refs를 **`git` 명령 없이** 메모리에서 읽음.
  - 이유: 업로드 zip의 `.git/config`(core.fsmonitor·core.pager·diff 외부 명령)와 hooks는 `git` 명령이 실행해 버릴 수 있음.
    config·hooks·index·objects/info/alternates는 아예 읽지 않음.
  - 상한: 파일 25MB, 합계 40MB, 풀어 낸 글자 150MB, 객체 20만, delta 사슬 60, 커밋 3000. 넘으면 확인 불가.
- `check_04_secret_files.check(code, history=True)`: refs에서 닿는 커밋 전부를 걸으며
  ① 지금(HEAD) 파일에 없는 옛 내용의 1~3번 키, ② 어느 커밋에든 들어간 값 있는 `.env`류를 찾음.
  지금도 있는 키는 1~3번이 잡으므로 가린 값이 같으면 뺌(중복 감점 없음). 무료는 `history=False`(지금 `.env`만).

## 측정
| 대상 | 결과 | 시간 |
|---|---|---|
| 정확도: 이 저장소 객체 1121개 (delta 296개) vs `git cat-file` | 바이트 단위 전부 일치 | — |
| vibe_value_com (커밋 163, 파일 내용 575) | 통과 — 오탐 0 (테스트의 가짜 키는 실행 중 조각을 이어 만들어 기록에 없음) | 2.2초 (폴더 읽기 포함) |
| vibe_vuln_apps (커밋 44, 파일 내용 160) | 실패 — `code_cases/c10-repo-alarm/.env` 커밋됨 (일부러 넣은 사례, 맞음) | 0.4초 |
| 테스트 저장소 12개 경우 | 지운 키·커밋 후 지운 .env·묶음+delta·악성 config zip(명령 실행 0)·깨진 묶음·압축 폭탄 | 0.7초 |

## 한계
- 남의 실제 저장소 기록으로는 아직 안 잼. GitHub "Download ZIP"엔 `.git`이 없어 zip 입력은 `.git`째 묶은 경우만.
- ⑤ 서버가 저장소를 받는 부분(clone)은 6단계 — 받을 때도 `git clone` 뒤 이 파서로만 읽으면 됨(받은 저장소 설정을 실행하지 않음).
- 커밋 메시지·작성자는 보지 않음 (개인정보). 근거엔 짧은 커밋 번호·파일 경로·가린 키만.

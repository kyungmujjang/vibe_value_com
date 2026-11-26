# vibe_value (가칭)

바이브 코딩으로 만든 웹앱의 배포 주소나 코드(붙여넣기)를 넣으면 (회원은 GitHub 공개 저장소까지)
**혼자 쓰기 안전도**와 **공유 적합도**를 각각 100점 만점으로 점수화하고, 한국어 개선 리포트를 붙여 주는 서비스.
국내 특화 점검(카카오·네이버 로그인, 토스·포트원 결제 키, 개인정보처리방침)이 차별점.

> 상태: 초기 개발 중. 점검 항목 1~3번(키 노출), 6번(DB 접근 규칙, 소유 인증 후), 14~17번(HTTPS, 보안 헤더, 소스맵·민감 파일, 에러 내부 정보), 18번(개인정보 처리방침·동의), 7번(관리자 무인증), 23·24번(모바일, 제목·공유 미리보기), 25번(미완성 흔적), 26번(개발용 설정), 27·28번(반복 요청, 버튼 가시성) 구현됨. 코드 입력(붙여넣기·저장소)은 1~3·12·13·19·21번.

## 원칙
- 점수는 LLM의 감이 아니라 체크리스트 통과 여부로 계산 (같은 앱 → 같은 점수)
- 보안 결과는 "발견된 문제 목록"만 표시. "안전함" 같은 보증 표현은 쓰지 않음
- 탐지한 키는 앞 10자 + "..."만 남김
- 도메인 소유 인증 전에는 능동 점검 항목을 실행하지 않음

## 구조
```
scanner/
  result.py          # 공통 결과 형식 CheckResult(항목 번호, 통과/실패/확인 불가, 근거)
  checks/            # 점검 항목 하나 = 파일 하나
    _secrets.py      # 키 항목(1~3번) 공통: 마스킹, 중복 묶기, 주소 점검 흐름
    check_01_api_keys.py
    check_02_payment_social_keys.py
    check_03_db_admin_keys.py
    check_06_db_rules.py
    check_14_https.py ~ check_17_error_leak.py
    check_18_privacy_consent.py
    check_07_admin_no_auth.py
    check_23_mobile.py, check_24_title_og.py
    check_25_unfinished.py, check_26_dev_settings.py
    check_27_request_flood.py, check_28_button_visibility.py
  api.py             # 점검 서버 (FastAPI): 주소 점검 접수·조회, 코드 점검
  url_scan.py        # 주소 점검 전체 흐름 (빠른 항목부터)
  report.py          # 결과 → 점수 카드 모양 (28개, 점수 2개, 점검 범위)
  items.py           # 항목 이름·입력 방식별 미점검 이유
  llm/               # 회원 전용 LLM 판정 (5·9·11번): 조각 자르기, 데이터로 감싸기, 예산 상한
  netguard.py        # 내부망 요청 막기 (SSRF)
  code_input.py      # 코드 입력 형식 (붙여넣기 / 저장소 폴더), 상한·제외 규칙
  code_checks.py     # 코드 입력에 돌리는 규칙 항목 모음
  browser.py         # 브라우저 점검 공통 설정 (휴대폰 크기, load 후 고정 대기)
  browser_session.py # 화면 점검 7개 항목(7·18·23·25·26·27·28)을 브라우저 한 번으로
  http.py            # 상태·헤더까지 받는 요청 (같은 사이트 안에서만 이동 따라감)
  ownership.py       # 소유 인증 증표. 없으면 능동 점검(6번, 16번, 17번 잘못된 입력)은 요청을 보내지 않음
eval/                # 정답지 (ground_truth.csv: 정답지 앱 × 점검 항목 28개)
  regress.py         # 주소 항목을 정답지 배포본에 돌려 정답과 비교
  regress_llm.py     # LLM 항목 평가 (실제 API 호출, --dry-run 가능)
  regress_code.py    # 코드 항목을 정답지 앱 소스 폴더에 돌려 정답과 비교
experiments/         # 판정 방식 실험 기록 (날짜별 폴더: 스크립트·결과·결론)
tests/               # pytest, 네트워크 없이 실행
```

## 실행
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # 값 채우기 (커밋 금지)
python -m pytest -q

# 점검 서버
uvicorn scanner.api:app --port 8000   # 문서: http://127.0.0.1:8000/docs
curl -X POST localhost:8000/scan/url -H 'content-type: application/json' -d '{"url":"https://example.com"}'
curl localhost:8000/scan/<job_id>
```

## 알려진 한계
점검 항목 1~3번(API 키 노출)은 정규식으로 **연속된 문자열**만 찾습니다. 아래 경우는 탐지하지 못합니다. 이 경우 결과는 "통과"로 나오며, 키가 없다는 보증이 아닙니다.

- 쪼개진 문자열: `"sk-" + "proj-" + "..."`, 배열 `join`, 템플릿 리터럴 조합
- 인코딩·난독화: base64(`atob("c2st...")`), hex, 문자 코드 배열, 뒤집은 문자열
- 런타임에 받아오는 키: 페이지 로드 후 API 응답으로 내려오는 키
- 실행 중에 주소를 만들어 부르는 JS: 상대 경로 import·modulepreload·Vite 묶음 목록은 따라가지만(같은 사이트, 최대 50개), 문자열을 조합해 만든 주소나 다른 사이트의 JS는 읽지 않음
- 수집하지 않는 리소스: CSS, JSON, 워커 파일 등

## 평가 결과
(5단계에서 채움: 탐지율 / 오탐율 / 재현성)

2번의 카카오 Admin 키·네이버·포트원 비밀값은 형식만으로 공개 키와 구분되지 않아 **변수·속성 이름**(`KAKAO_ADMIN_KEY` 등)이나 `KakaoAK` 머리글이 있어야 찾습니다. 압축으로 이름이 사라진 값은 놓칩니다.

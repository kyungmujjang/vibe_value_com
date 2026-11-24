# vibe_value (가칭)

바이브 코딩으로 만든 웹앱의 URL을 넣으면 보안·디자인·완성도를 체크리스트 기반 100점 만점으로 점수화하고,
한국어 개선 리포트를 붙여 주는 서비스. 국내 특화 점검(카카오·네이버 로그인, 토스·포트원 결제 키, 개인정보처리방침)이 차별점.

> 상태: 초기 개발 중. 점검 항목 1번(API 키 노출)만 구현됨.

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
    check_01_api_keys.py
eval/                # 정답지·평가 스크립트 (예정)
tests/               # pytest, 네트워크 없이 실행
```

## 실행
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # 값 채우기 (커밋 금지)
python -m pytest -q
```

## 평가 결과
(5단계에서 채움: 탐지율 / 오탐율 / 재현성)

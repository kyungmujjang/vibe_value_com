"""점검 항목 28개의 이름과, 입력 방식별로 지금 점검할 수 있는 항목 (CLAUDE.md "점검 항목" 표)."""
from scanner.scoring import SEVERITY, SOLO_ITEMS

NAMES = {
    1: "AI API 키 노출", 2: "결제·소셜 로그인 비밀 키 노출", 3: "DB 관리자 키 노출", 4: "비밀값이 git 기록에 남음",
    5: "AI 호출 비용 상한·반복 호출 방지 없음", 6: "DB 접근 규칙 꺼짐", 7: "관리자 기능 무인증", 8: "과도한 권한 요청",
    9: "입력값이 쿼리·명령으로 실행 (인젝션)", 10: "AI 챗봇 프롬프트 유출", 11: "확인 없는 삭제·덮어쓰기",
    12: "취약하거나 존재하지 않는 패키지", 13: "라이브러리 버전 미고정", 14: "HTTPS 미적용", 15: "보안 헤더 누락",
    16: "소스맵·민감 파일 공개", 17: "에러에 내부 정보 노출", 18: "개인정보 수집하는데 처리방침·동의 없음",
    19: "내 개인정보가 코드에 포함", 20: "설명서(README)·실행 방법 없음", 21: "다른 PC에서 실행 불가",
    22: "라이선스 표시 없음", 23: "모바일 대응", 24: "기본값 제목·공유 미리보기 없음", 25: "미완성 흔적",
    26: "개발용 설정이 배포본에 남음", 27: "반복·폭주 요청", 28: "버튼 가시성",
}

URL_ITEMS = (1, 2, 3, 6, 7, 14, 15, 16, 17, 18, 23, 24, 25, 26, 27, 28)  # 구현된 주소 항목
CODE_ITEMS = (1, 2, 3, 12, 13, 19, 21)  # 구현된 코드 항목 (비회원 규칙만)
ACTIVE_ITEMS = (6, 16)  # 소유 인증 없으면 미점검 (17번은 세부 하나만)
LLM_ITEMS = (5, 9, 11)  # 회원 LLM 판정 (4단계 LLM 레이어)
REPO_ITEMS = (4, 20, 22)  # 저장소 단위 (⑤에서만)


def not_checked_reason(item_id: int, mode: str) -> str:
    """이 입력 방식에서 이 항목을 못 보는 이유 (점수 카드의 점검 범위 설명용)."""
    if item_id == 10:
        return "아직 점검하지 않는 항목 (챗봇 점검 준비 중)"
    if item_id in LLM_ITEMS:
        return "코드를 LLM으로 판정하는 항목 — 회원 점검에서 제공 예정"
    if mode == "url":
        if item_id in REPO_ITEMS or item_id in (8, 12, 13, 19, 21):
            return "코드 항목 — 배포 주소로는 볼 수 없음 (코드를 붙여 넣으면 점검)"
    if mode == "code":
        if item_id in REPO_ITEMS:
            return "저장소 단위 항목 — 붙여 넣은 코드로는 볼 수 없음 (GitHub 저장소 연결 시 점검 예정)"
        if item_id == 8:
            return "아직 점검하지 않는 항목"
        return "웹 주소 항목 — 코드 붙여넣기로는 볼 수 없음 (배포 주소를 넣으면 점검)"
    return "아직 점검하지 않는 항목"


def describe(item_id: int) -> dict:
    return {"id": item_id, "name": NAMES[item_id], "severity": SEVERITY[item_id], "solo": item_id in SOLO_ITEMS}

import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "운영원칙 · VIBEL" };

// 바꾸면 이용약관과 같이 시행 7일 전(불리하면 30일 전) 알리고 아래 변경 이력에 적는다 (약관 제11조, 2026-12-01).
const EFFECTIVE = "2026년 12월 2일";

export default function Rules() {
  return (
    <div className="wrap layout">
      <main className="main doc">
        <div className="boardHead"><h1>운영원칙</h1><span className="small">시행 {EFFECTIVE}</span></div>

        <h2>숨기거나 지우는 글·댓글</h2>
        <ul>
          <li>남의 프로젝트를 직접 만든 것처럼 올리기, 남의 프로젝트 등급·구멍 공개</li>
          <li>비밀 키·비밀번호·개인정보가 보이는 캡처·코드</li>
          <li>피싱·악성 코드·도박·불법 광고, 같은 글 반복</li>
          <li>욕설·혐오·특정인 공격</li>
        </ul>

        <h2>프로젝트 게시판</h2>
        <ul>
          <li>직접 만든 것도, 남이 만든 것 소개도 가능. "주인 인증" 표시는 주인 인증을 통과한 글에만</li>
          <li>만든 사람이 요청하면 소개 글 내림</li>
          <li>사진: 남의 저작물·선정적 그림·개인정보·비밀 키가 보이는 화면 금지</li>
          <li>"주인 인증" 표시는 주인 인증을 통과한 글에만 (첫 화면 meta 태그나 /.well-known/vibel-verify.txt). 성적표는 글에 안 붙음</li>
          <li>등급 ≠ 안전 보증</li>
        </ul>

        <h2>Agent Skills 게시판</h2>
        <ul>
          <li>Agent Skill(Impeccable 같은 SKILL.md 묶음)·Cursor 규칙·프롬프트 등 AI 코딩 도구 설정 공유</li>
          <li>남이 만든 스킬은 출처·라이선스 표시</li>
          <li>실행 파일을 내려받거나 명령을 실행하는 스킬은 그 사실을 본문에 표시</li>
          <li>비밀 키·개인 경로가 든 설정 파일 금지</li>
          <li>받은 스킬은 설치 전에 직접 읽어 보기 — VIBEL은 스킬 내용을 검증하지 않음</li>
        </ul>

        <h2>글 본문 링크</h2>
        <ul>
          <li>글 본문에 쓴 https 주소는 누를 수 있는 링크 (새 창)</li>
          <li>http·단축 주소·바로 내려받는 파일 주소는 링크가 안 되고 글자로</li>
          <li>댓글의 주소는 글자로만</li>
          <li>피싱·악성 코드·도박·불법 광고 링크는 숨김 + 이용 정지</li>
        </ul>
        <h2>비회원 댓글</h2>
        <ul>
          <li>사람 확인(캡차) 후 등록</li>
          <li>링크는 회원만</li>
          <li>닉네임 옆 번호 (글마다 먼저 단 순서)</li>
          <li>연속 작성 제한</li>
        </ul>

        <h2>조치</h2>
        <ul>
          <li>위 글·댓글은 숨김 — 쓴 사람·운영자만 내용, 다른 사람에게는 &ldquo;운영자가 숨긴 글(댓글)입니다&rdquo;</li>
          <li>운영자가 확인 후 되살리거나 삭제 (사진까지)</li>
          <li>회원 이용 정지 30분·1일·30일·영구 (사유와 끝나는 때는 화면 맨 위에) — 정지 중엔 쓰기·추천·신고 안 됨, 읽기·내 글 삭제·탈퇴는 됨</li>
          <li>손님은 IP 해시로 최대 30일 정지 — 그 IP에서 손님 댓글·추천·신고 안 됨</li>
          <li>개인정보·비밀 키 노출은 확인 즉시 완전 삭제</li>
          <li>영구 정지·회원 자격 삭제는 이메일로 이유 알림, 7일 소명 기회 (<Link href="/terms">이용약관</Link> 제6조)</li>
          <li>잘못 숨겨졌다고 생각하면 개인정보처리방침 8번 연락처로 이의</li>
        </ul>

        <h2>신고·문의</h2>
        <p>글의 신고 버튼 또는 개인정보처리방침 8번 연락처로. 신고는 운영자가 직접 보고 숨김 여부를 정함(신고 수만으로 자동으로 가리지 않음). 개인정보·비밀 키 노출은 먼저 처리함.</p>
        <p>사생활 침해·명예훼손 삭제 요청과 임시조치(30일 가림)는 <Link href="/terms">이용약관</Link> 제7조, 저작권 침해 신고는 제8조 절차대로.</p>

        <h2>변경</h2>
        <p>바꾸면 시행 7일 전(불리한 변경은 30일 전)부터 이 화면과 공지 게시판에 알림.</p>
        <ul className="small">
          <li>2026년 12월 2일: 처음 시행 (가입한 회원이 없던 시범 운영 기간(2026년 11월 27일~12월 2일)의 판들을 이 판으로 정리)</li>
        </ul>

        <p className="small"><Link href="/terms">이용약관</Link> · <Link href="/privacy">개인정보처리방침</Link></p>
      </main>
    </div>
  );
}

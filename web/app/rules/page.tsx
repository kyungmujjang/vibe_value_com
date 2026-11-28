import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "운영원칙 · VIBEL" };

export default function Rules() {
  return (
    <div className="wrap layout">
      <main className="main doc">
        <div className="boardHead"><h1>운영원칙</h1></div>

        <h2>지워지는 글·댓글</h2>
        <ul>
          <li>남의 앱 점수·구멍 공개 (주인 인증 없는 점수 글)</li>
          <li>비밀 키·비밀번호·개인정보가 보이는 캡처·코드</li>
          <li>피싱·악성 코드·도박·불법 광고, 같은 글 반복</li>
          <li>욕설·혐오·특정인 공격</li>
        </ul>

        <h2>점수 글</h2>
        <ul>
          <li>주인 인증한 본인 프로그램만</li>
          <li>공개는 점수와 문제 분야·개수까지. 구체적인 구멍 위치는 공개 안 함</li>
          <li>점수 ≠ 안전 보증</li>
        </ul>

        <h2>비회원 댓글</h2>
        <ul>
          <li>사람 확인(캡차) 후 등록</li>
          <li>링크는 회원만</li>
          <li>닉네임 옆 #식별 꼬리 (IP 숫자 표시 안 함)</li>
          <li>연속 작성 제한</li>
        </ul>

        <h2>신고·문의</h2>
        <p>개인정보처리방침 8번 연락처로. 개인정보·비밀 키 노출은 먼저 처리함.</p>

        <p className="small"><Link href="/terms">이용약관</Link> · <Link href="/privacy">개인정보처리방침</Link></p>
      </main>
    </div>
  );
}

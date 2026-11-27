import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "개인정보처리방침 · VIBEL" };

// 실제로 하는 처리만 적는다. 처리가 바뀌면(정밀 점검의 AI 판정 등) 이 문서를 먼저 고치고 9번 변경 이력에 적는다.
// 보호책임자 연락처는 저장소에 적지 않고 서버 환경 변수 CONTACT_EMAIL로 받는다.
const EFFECTIVE = "2026년 11월 28일";

export default function Privacy() {
  const contact = process.env.CONTACT_EMAIL || "";
  return (
    <div className="wrap layout">
      <main className="main doc">
        <div className="boardHead"><h1>개인정보처리방침</h1><span className="small">시행 {EFFECTIVE}</span></div>

        <p>VIBEL(이하 &ldquo;서비스&rdquo;)은 「개인정보 보호법」에 따라 이용자의 개인정보를 아래와 같이 처리합니다.</p>

        <h2>1. 처리하는 개인정보와 목적</h2>
        <table>
          <thead><tr><th>구분</th><th>항목</th><th>목적</th></tr></thead>
          <tbody>
            <tr><td>회원 (GitHub 로그인)</td><td>GitHub 계정 번호·아이디·이름·프로필 사진 주소·이메일</td><td>회원 확인, 로그인 유지, 부정 이용 방지</td></tr>
            <tr><td>회원 (카카오·구글 로그인, 제공 예정)</td><td>카카오: 회원 번호·닉네임 / 구글: 계정 번호·이름·프로필 사진 주소·이메일</td><td>같음</td></tr>
            <tr><td>회원 공통</td><td>VIBEL 닉네임, 작성한 글·댓글, 가입·로그인 시각, 로그인 때의 접속 IP</td><td>게시판 운영, 보안 사고 확인</td></tr>
            <tr><td>비회원 댓글</td><td>닉네임, 비밀번호(복원할 수 없는 해시로만 저장), IP 앞 두 자리(댓글에 공개), IP 해시, 사람 확인 결과(Cloudflare Turnstile이 접속 IP·브라우저 정보로 판단)</td><td>댓글 수정·삭제 본인 확인, 자동 도배·광고 방지</td></tr>
            <tr><td>점수 내기 (가입 없이)</td><td>점검할 배포 주소 또는 붙여 넣은 코드, IP 해시</td><td>점검 실행, 하루 이용 횟수 제한</td></tr>
            <tr><td>자동 수집</td><td>접속 IP, 브라우저 정보, 요청 주소·시각 (호스팅 업체의 접속 기록)</td><td>서비스 운영, 장애·공격 대응</td></tr>
          </tbody>
        </table>
        <ul>
          <li><b>회원 로그인은 지금 닫혀 있습니다.</b> 다시 열면 위 회원 항목을 이 방침대로 처리합니다. 지금 받는 것은 비회원 댓글·점수 내기·자동 수집 항목뿐입니다.</li>
          <li>화면과 VIBEL의 게시판 표에는 <b>닉네임만</b> 씁니다. 이메일은 로그인 기록(Supabase 인증 시스템)에만 남고 화면에 보이지 않으며, 마케팅에 쓰지 않습니다.</li>
          <li>붙여 넣은 코드와 점검한 주소는 <b>점검이 끝나면 저장하지 않습니다.</b> 코드 속 비밀 키가 발견되면 결과에는 앞 몇 글자만 가려서 보여 줍니다.</li>
          <li>IP 해시는 IP를 비밀 값과 섞어 되돌릴 수 없게 바꾼 값입니다. 원본 IP는 DB에 저장하지 않습니다.</li>
          <li>만 14세 미만은 회원으로 가입할 수 없습니다.</li>
        </ul>

        <h2>2. 보유 기간과 파기</h2>
        <ul>
          <li>회원 정보·닉네임: 회원 탈퇴 때까지. 탈퇴하면 바로 지웁니다. 작성한 글·댓글은 탈퇴 전에 직접 지우거나 탈퇴할 때 함께 지워 달라고 요청할 수 있습니다.</li>
          <li>비회원 댓글의 닉네임·비밀번호 해시·IP 앞 두 자리·IP 해시: 그 댓글이 지워질 때까지.</li>
          <li>점수 내기 횟수 기록(IP 해시): 이틀이 지나면 지웁니다.</li>
          <li>로그인 기록(접속 IP 포함)과 호스팅 접속 기록: 각 업체(Supabase·Vercel)의 기본 보관 기간이 지나면 자동으로 지워집니다.</li>
          <li>파기는 DB에서 되돌릴 수 없게 지우는 방식으로 합니다. 종이 문서는 만들지 않습니다.</li>
        </ul>

        <h2>3. 제3자 제공</h2>
        <p>이용자의 개인정보를 제3자에게 제공하지 않습니다. 법령에 따라 수사기관 등이 적법하게 요구하는 경우는 예외입니다.</p>

        <h2>4. 처리 위탁과 국외 이전</h2>
        <p>서비스 운영을 위해 아래 업체에 처리를 맡기며, 그 과정에서 개인정보가 국외로 이전될 수 있습니다. 서비스 이용(가입·댓글·점수 내기) 시점에 네트워크를 통해 전송됩니다.</p>
        <table>
          <thead><tr><th>받는 자 (나라)</th><th>맡기는 일</th><th>이전 항목</th><th>보관 위치·기간</th></tr></thead>
          <tbody>
            <tr><td>Supabase, Inc. (미국)</td><td>DB·로그인</td><td>1번의 회원·댓글 정보, 로그인 기록</td><td>대한민국(서울) 서버 · 2번 기간까지</td></tr>
            <tr><td>Vercel Inc. (미국)</td><td>웹사이트·서버 실행</td><td>접속 기록, 점수 내기에 넣은 주소·코드(점검 중에만)</td><td>서울 서버에서 실행, 접속 기록은 미국 등 · 업체 기본 보관 기간</td></tr>
            <tr><td>Cloudflare, Inc. (미국)</td><td>비회원 댓글의 사람 확인(Turnstile)</td><td>접속 IP, 브라우저·기기 정보 (댓글 쓸 때만)</td><td>미국 등 · Cloudflare 정책에 따름 (VIBEL은 확인 결과만 받고 저장 안 함)</td></tr>
            <tr><td>Google LLC (미국)</td><td>글꼴 제공(Google Fonts)</td><td>접속 IP, 브라우저 정보</td><td>Google 정책에 따름</td></tr>
          </tbody>
        </table>
        <ul>
          <li>로그인을 고르면 GitHub(미국)·카카오(대한민국)·Google(미국)의 로그인 화면으로 이동하며, 그 업체가 이용자 동의를 받아 1번의 항목을 VIBEL에 보내 줍니다.</li>
          <li>국외 이전을 원하지 않으면 회원 가입·댓글을 하지 않으면 됩니다. 다만 웹사이트 자체가 위 업체에서 실행되므로 접속 기록은 남습니다.</li>
          <li>지금은 AI(LLM) 회사에 코드를 보내지 않습니다. 유료 정밀 점검을 시작하면 이 방침을 먼저 고쳐 알립니다.</li>
        </ul>

        <h2>5. 이용자의 권리와 행사 방법</h2>
        <ul>
          <li>자기 개인정보의 열람·정정·삭제·처리 정지와 회원 탈퇴를 요구할 수 있습니다. 아래 7번 연락처로 요청하면 10일 안에 처리하고 결과를 알립니다.</li>
          <li>닉네임은 한 번 정하면 화면에서 바꿀 수 없으니 변경도 같은 방법으로 요청합니다.</li>
          <li>비회원 댓글은 작성할 때 정한 비밀번호로 본인임을 확인합니다.</li>
        </ul>

        <h2>6. 안전성 확보 조치</h2>
        <ul>
          <li>DB 행 단위 접근 제어(RLS)를 모든 표에 켜고, 브라우저에는 공개해도 되는 열만 읽기로 줍니다. 쓰기는 서버만 합니다.</li>
          <li>비밀번호는 복원할 수 없는 해시(scrypt)로, IP는 해시와 앞 두 자리로만 저장합니다.</li>
          <li>로그인 쿠키는 자바스크립트로 읽을 수 없고(HttpOnly) HTTPS에서만 보냅니다.</li>
          <li>관리자 키는 서버 환경 변수에만 두고 코드·저장소에 넣지 않습니다. 접근 권한은 운영자 1명으로 제한합니다.</li>
        </ul>

        <h2>7. 쿠키</h2>
        <p>로그인 유지에 꼭 필요한 쿠키만 씁니다. 분석·광고 쿠키는 쓰지 않습니다.</p>
        <table>
          <thead><tr><th>이름</th><th>용도</th><th>기간</th></tr></thead>
          <tbody>
            <tr><td>vb_at</td><td>로그인 상태</td><td>1시간</td></tr>
            <tr><td>vb_rt</td><td>로그인 연장</td><td>30일 (로그아웃 시 삭제)</td></tr>
            <tr><td>vb_pkce</td><td>로그인 과정 보호</td><td>10분</td></tr>
          </tbody>
        </table>
        <p>브라우저 설정에서 쿠키를 막을 수 있지만, 그러면 로그인이 되지 않습니다.</p>

        <h2>8. 개인정보 보호책임자</h2>
        <ul>
          <li>책임자: VIBEL 운영자 (개인 운영)</li>
          <li>연락처: {contact ? <a href={`mailto:${contact}`}>{contact}</a> : "등록 중"}</li>
        </ul>
        <p>개인정보 침해 신고·상담: 개인정보침해신고센터(privacy.kisa.or.kr, 국번 없이 118), 개인정보분쟁조정위원회(kopico.go.kr, 1833-6972), 대검찰청(국번 없이 1301), 경찰청(ecrm.police.go.kr, 국번 없이 182).</p>

        <h2>9. 변경</h2>
        <p>이 방침을 바꾸면 시행 7일 전(이용자에게 불리한 변경은 30일 전)부터 이 화면에 알립니다.</p>
        <ul><li>2026년 11월 28일: 비회원 댓글 사람 확인(Cloudflare Turnstile) 추가 — 위탁·국외 이전 표에 Cloudflare</li><li>{EFFECTIVE}: 처음 시행</li></ul>

        <p className="small"><Link href="/terms">이용약관</Link> · <Link href="/rules">운영원칙</Link></p>
      </main>
    </div>
  );
}

// 내 정보 (2026-12-01): 닉네임 바꾸기(30일에 한 번) + 내 글 + 회원 탈퇴.
// 탈퇴는 가입처럼 화면에서 바로(개인정보보호법 38조④). 글·댓글을 한꺼번에 지우는 단추는 두지 않음(사용자 결정) — 내 글 목록에서 하나씩 지우고 탈퇴.
// 안내 문구는 ~ㅂ니다체(2026-12-01 사용자: 탈퇴처럼 무거운 안내는 문장으로).
import Link from "next/link";
import { redirect } from "next/navigation";
import NicknameChange from "@/components/NicknameChange";
import PostRow from "@/components/PostRow";
import WithdrawButton from "@/components/WithdrawButton";
import { currentUser, nicknameChangedAt } from "@/lib/auth";
import { PAGE_SIZE, listMyPosts, type PostRow as Row } from "@/lib/db";
import { isAdmin, nextNickChange } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 정보 · VIBEL", robots: { index: false } };

export default async function Me({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const me = await currentUser();
  if (!me) redirect("/login?next=/me");
  const page = Math.min(1000, Math.max(1, Number((await searchParams).page) || 1));
  const next = me.nickname ? nextNickChange(await nicknameChangedAt(me.id)) : null;
  // 다음에 바꿀 수 있는 날 (한국 시간 "12월 31일")
  const until = next ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }).format(next) : null;
  let posts: Row[] = [];
  let failed = false;
  if (me.nickname) {
    try { posts = await listMyPosts(me.id, page); } catch { failed = true; }
  }
  return (
    <div className="wrap layout">
      <main className="main doc me" style={{ maxWidth: 640, margin: "0 auto" }}>
        <div className="boardHead"><h1>내 정보</h1></div>
        <p>닉네임 <b>{me.nickname ?? "가입 안 마침"}</b></p>
        {me.nickname && <NicknameChange current={me.nickname} until={until} locked={isAdmin(me.nickname)} />}

        {me.nickname && <>
          <h2 id="posts">내 글</h2>
          {failed && <div className="empty">글을 불러오지 못함<div><a href={`/me?page=${page}#posts`} className="btn ghost retry">다시 불러오기</a></div></div>}
          {!failed && posts.length === 0 && <p className="empty">{page > 1 ? "더 없음" : "쓴 글 없음"}</p>}
          <div className="me-posts">{posts.map((p) => <PostRow key={p.id} p={p} mine />)}</div>
          {(page > 1 || posts.length >= PAGE_SIZE) && <nav className="pager" aria-label="쪽">
            {page > 1 && <Link href={`/me?page=${page - 1}#posts`}>이전</Link>}
            <span className="on" aria-current="page">{page}</span>
            {posts.length >= PAGE_SIZE && <Link href={`/me?page=${page + 1}#posts`}>다음</Link>}
          </nav>}
        </>}

        <h2 id="leave">회원 탈퇴</h2>
        <ul className="me-leave">
          <li>탈퇴하면 로그인 계정과 닉네임, 이메일이 바로 삭제됩니다.</li>
          <li><b>쓴 글·댓글·사진은 삭제되지 않고 남습니다.</b> 작성자는 &ldquo;탈퇴&rdquo;로 표시됩니다.</li>
          <li>지우고 싶은 글과 댓글은 탈퇴하기 전에 직접 삭제해 주십시오. 글은 위 &ldquo;내 글&rdquo;에서, 댓글은 각 글 화면에서 지울 수 있습니다.</li>
          <li>탈퇴한 뒤에는 본인이 쓴 글인지 확인할 방법이 없어, 남은 글의 삭제 요청을 받을 수 없습니다.</li>
          <li>같은 계정으로 다시 가입하면 새 회원이 되며, 예전 글과는 연결되지 않습니다.</li>
          <li>로그인 기록(시각·접속 IP)은 부정 이용 확인을 위해 180일 동안 보관한 뒤 삭제합니다(<Link href="/privacy#p2">개인정보처리방침 2번</Link>).</li>
          <li>GitHub·카카오·구글에 남은 VIBEL 연결은 각 서비스의 계정 설정에서 해제할 수 있습니다.</li>
        </ul>
        <WithdrawButton />
      </main>
    </div>
  );
}

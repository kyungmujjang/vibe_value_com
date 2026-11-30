import { redirect } from "next/navigation";
import WriteForm from "@/components/WriteForm";
import { currentUser } from "@/lib/auth";
import { NOTICE, WRITE_HEADS } from "@/lib/post";
import { isAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Write({ searchParams }: { searchParams: Promise<{ head?: string }> }) {
  const { head } = await searchParams; // 게시판에서 누른 글쓰기면 그 말머리를 먼저 골라 둠 (2026-11-30)
  const me = await currentUser();
  if (!me) redirect("/login?next=/write");
  if (!me.nickname) redirect("/onboarding?next=/write");
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
        <div className="boardHead"><h1>글쓰기</h1><span className="small">{me.nickname}</span></div>
        <WriteForm heads={isAdmin(me.nickname) ? [NOTICE, ...WRITE_HEADS] : [...WRITE_HEADS]} initialHead={head} />
      </main>
    </div>
  );
}

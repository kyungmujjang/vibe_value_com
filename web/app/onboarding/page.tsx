import { redirect } from "next/navigation";
import NicknameForm from "@/components/NicknameForm";
import { currentUser } from "@/lib/auth";
import { safeNext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const me = await currentUser();
  if (!me) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (me.nickname) redirect(next);
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 420, margin: "0 auto" }}>
        <div className="boardHead"><h1>닉네임 정하기</h1><span className="small">한 번 정하면 못 바꿈</span></div>
        <NicknameForm next={next} />
      </main>
    </div>
  );
}

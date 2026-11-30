import { redirect } from "next/navigation";
import AppForm from "@/components/AppForm";
import { currentUser } from "@/lib/auth";
import { cleanAppUrl } from "@/lib/app";

export const dynamic = "force-dynamic";

export default async function NewApp({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const sp = await searchParams;
  const url = cleanAppUrl(sp.url) || "";
  const next = `/apps/new${url ? `?url=${encodeURIComponent(url)}` : ""}`;
  const me = await currentUser();
  if (!me) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!me.nickname) redirect(`/onboarding?next=${encodeURIComponent(next)}`);
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
        <div className="boardHead"><h1>프로젝트 글쓰기</h1></div>
        <AppForm initialUrl={url} />
      </main>
    </div>
  );
}

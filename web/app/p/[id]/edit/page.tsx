import { notFound, redirect } from "next/navigation";
import WriteForm from "@/components/WriteForm";
import AppForm from "@/components/AppForm";
import { imageUrl } from "@/lib/app";
import { currentUser } from "@/lib/auth";
import { getPost } from "@/lib/db";
import { NOTICE, WRITE_HEADS } from "@/lib/post";
import { isAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const me = await currentUser();
  if (!me) redirect(`/login?next=/p/${id}/edit`);
  const post = await getPost(id).catch(() => null);
  if (!post || post.author_id !== me.id) notFound();
  const heads = isAdmin(me.nickname) ? [...WRITE_HEADS, NOTICE] : [...WRITE_HEADS];
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const img = (p: string | null) => { const u = imageUrl(base, p); return u && p ? { path: p, url: u } : null; };
  if (post.head === "앱" && post.app) {
    const a = post.app;
    return (
      <div className="wrap layout">
        <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
          <div className="boardHead"><h1>프로젝트 수정</h1></div>
          <AppForm edit={{ id: post.id, name: post.title, tagline: a.tagline, category: a.category, url: a.url ?? "", body: post.body, platforms: a.platforms ?? [],
            icon: img(a.icon), shots: a.shots.map(img).filter((x): x is { path: string; url: string } => x !== null) }} />
        </main>
      </div>
    );
  }
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
        <div className="boardHead"><h1>글 수정</h1></div>
        <WriteForm heads={heads} edit={{ id: post.id, head: post.head, title: post.title, body: post.body, noticeBoard: post.notice_board ?? null, repo: post.repo ? `https://github.com/${post.repo.full_name}` : "", images: (post.images ?? []).map((p) => imageUrl(base, p) ?? "") }} />
      </main>
    </div>
  );
}

import { notFound, redirect } from "next/navigation";
import WriteForm from "@/components/WriteForm";
import { currentUser } from "@/lib/auth";
import { getPost } from "@/lib/db";
import { NOTICE, WRITE_HEADS, canOpenEdit } from "@/lib/post";
import { isAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const me = await currentUser();
  if (!me) redirect(`/login?next=/p/${id}/edit`);
  const post = await getPost(id).catch(() => null);
  if (!post || post.author_id !== me.id || post.head === "앱") notFound();
  if (!canOpenEdit(post.created_at)) redirect(`/p/${id}`); // 올린 뒤 5분이 지나면 수정 못 함
  const heads = isAdmin(me.nickname) ? [...WRITE_HEADS, NOTICE] : [...WRITE_HEADS];
  return (
    <div className="wrap layout">
      <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
        <div className="boardHead"><h1>글 수정</h1></div>
        <WriteForm heads={heads} edit={{ id: post.id, head: post.head, title: post.title, body: post.body }} />
      </main>
    </div>
  );
}

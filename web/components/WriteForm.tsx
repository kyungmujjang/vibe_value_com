"use client";
import { showError } from "@/lib/formError";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { shrink, type Pic } from "@/lib/imageShrink";
import { compact, MAX_POST_IMAGES } from "@/lib/postImages";
import { plainText } from "@/lib/richText";
import { NOTICE, NOTICE_TARGETS } from "@/lib/post";
const SKILL = "스킬"; // Agent Skills 말머리
import { noticeBoardLabel } from "@/lib/boards";
import RichEditor, { type EditorApi } from "./RichEditor";

type Num = Pic & { n: number }; // n = 본문 자리 표시 "[사진 n]"의 번호

type Edit = { id: number; head: string; title: string; body: string; images?: string[]; noticeBoard?: string | null; repo?: string }; // images = 있던 사진 주소 (편집기에 그림)

/** 글쓰기·수정 같은 양식. heads = 고를 수 있는 말머리 (운영자는 공지 포함). */
export default function WriteForm({ heads, edit, initialHead }: { heads: string[]; edit?: Edit; initialHead?: string }) {
  const router = useRouter();
  const [head, setHead] = useState<string>(edit && heads.includes(edit.head) ? edit.head : initialHead && heads.includes(initialHead) ? initialHead : heads[0]);
  // 공지가 걸릴 게시판 (2026-12-02 사용자: 게시판마다 공지). "" = 전체글. 게시판에서 글쓰기를 눌렀으면 그 게시판으로 시작
  const [noticeBoard, setNoticeBoard] = useState<string>(edit ? edit.noticeBoard ?? "" : initialHead && (NOTICE_TARGETS as readonly string[]).includes(initialHead) ? initialHead : "");
  const [title, setTitle] = useState(edit?.title ?? "");
  const [repo, setRepo] = useState(edit?.repo ?? ""); // Agent Skills 글만: GitHub 저장소 주소 (2026-12-07 사용자, 선택)
  const [body, setBody] = useState(edit?.body ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // 글 중간 사진 (2026-12-01 사용자: "글 중간중간에 사진 붙여넣기"): 사진을 고르거나 붙여 넣으면 커서 자리에 "[사진 n]"이 들어가고,
  // 글 화면이 그 자리에 사진을 그림. 새 글만 (수정 땐 있던 사진 자리 표시를 옮기거나 지울 수만 있음).
  const [pics, setPics] = useState<Num[]>([]);
  const editor = useRef<EditorApi | null>(null); // 글 꾸미기 편집기 (2026-12-02): 사진은 커서 자리에 그림으로 들어감

  async function add(files: File[]) {
    const room = MAX_POST_IMAGES - pics.length;
    const got: Pic[] = [];
    for (const f of files.slice(0, room)) { const p = await shrink(f, 1280, false); if (p) got.push(p); }
    if (!got.length) return;
    let next = Math.max(0, ...pics.map((p) => p.n)) + 1;
    const made = got.map((p) => ({ ...p, n: next++ }));
    setPics((s) => [...s, ...made]);
    editor.current?.insertPics(made.map((p) => ({ n: p.n, url: p.url })));
  }

  function remove(p: Num) {
    setPics((all) => all.filter((x) => x !== p));
    editor.current?.removePic(p.n);
  }

  return (
    <form
      className="box"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setMsg("");
        let init: RequestInit;
        const c = compact(body, pics.map((p) => p.n)); // 본문에 남은 사진만, 나온 순서대로 1..k
        if (!edit && c.order.length) {
          const fd = new FormData();
          fd.set("head", head); fd.set("title", title); fd.set("body", c.body); if (head === NOTICE) fd.set("noticeBoard", noticeBoard); if (head === SKILL) fd.set("repo", repo);
          c.order.forEach((n, i) => fd.append("images", pics.find((p) => p.n === n)!.blob, `s${i + 1}`));
          init = { method: "POST", body: fd };
        } else {
          init = { method: edit ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ head, title, body, ...(head === NOTICE ? { noticeBoard } : {}), ...(head === SKILL ? { repo } : {}) }) };
        }
        const res = await fetch(edit ? `/api/posts/${edit.id}` : "/api/posts", init).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        setBusy(false);
        if (res?.ok && data.id) { router.push(`/p/${data.id}`); router.refresh(); return; }
        const m = showError(res?.status, data.error); setMsg(m); setFailed(!m);
      }}
    >
      <div className="inline">
        <label htmlFor="head" className="sr">말머리</label>
        <select id="head" className="input" style={{ flex: "none", width: 96 }} value={head} onChange={(e) => setHead(e.target.value)}>
          {heads.map((h) => <option key={h} value={h}>{noticeBoardLabel(h)}</option>)}
        </select>
        <label htmlFor="title" className="sr">제목</label>
        <input id="title" className="input" placeholder="제목" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      {head === SKILL && (
        <div className="inline">
          <label htmlFor="repo" className="sr">GitHub 저장소 주소</label>
          <input id="repo" className="input" placeholder="GitHub 저장소 주소 (선택)" maxLength={200} value={repo} onChange={(e) => setRepo(e.target.value)} inputMode="url" />
        </div>
      )}
      {head === NOTICE && (
        <div className="inline">
          <label htmlFor="nb" className="small" style={{ flex: "none" }}>공지 걸 곳</label>
          <select id="nb" className="input" value={noticeBoard} onChange={(e) => setNoticeBoard(e.target.value)}>
            <option value="">전체글</option>
            {NOTICE_TARGETS.map((b) => <option key={b} value={b}>{noticeBoardLabel(b)}</option>)}
          </select>
        </div>
      )}
      <RichEditor initial={edit?.body ?? ""} api={editor} onChange={setBody}
        pic={(n) => edit?.images?.[n - 1] ?? null}
        onFiles={edit ? undefined : (files) => { add(files); }}
        tools={!edit && pics.length < MAX_POST_IMAGES ? (
          <label className="rte-b rte-wide rte-photo" aria-label="사진 넣기">
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="4" width="15" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" /><circle cx="7" cy="8.5" r="1.5" fill="currentColor" /><path d="M3 14l4-4 3 3 3-3 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
            <span>사진</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/heic" multiple className="sr" onChange={(e) => { add(Array.from(e.target.files || [])); e.target.value = ""; }} />
          </label>
        ) : null} />
      {!edit && pics.length > 0 && (
        <div className="w-pics">
          {pics.map((p) => (
            <span key={p.url} className="w-pic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" />
              <b>{p.n}</b>
              <button type="button" aria-label={`사진 ${p.n} 빼기`} onClick={() => remove(p)}>×</button>
            </span>
          ))}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className="small" style={{ flex: 1 }}>키·비밀번호 붙여 넣지 말 것</span>
        <button type="submit" className="btn" disabled={busy || !title.trim() || (!plainText(body).trim() && !/\[사진 ?\d/.test(body))} style={{ minHeight: 44 }}>{busy ? (edit ? "수정 중" : "등록 중") : failed ? (edit ? "다시 수정" : "다시 등록") : edit ? "수정" : "등록"}</button>
      </div>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

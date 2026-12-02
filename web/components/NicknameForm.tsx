"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";

// 가입 마지막 단계: 닉네임 + 필수 동의 3개. 셋 다 체크해야 버튼이 켜짐 (버튼 옆 안내 문구 없음).
const ITEMS = [
  { key: "terms", label: <><Link href="/terms" target="_blank">이용약관</Link> 동의 (필수)</> },
  { key: "privacy", label: <><Link href="/privacy" target="_blank">개인정보 수집·이용</Link> 동의 (필수)</> },
  { key: "age", label: <>만 14세 이상 (필수)</> },
] as const;
type Key = (typeof ITEMS)[number]["key"];
// 개인정보 수집·이용 동의 때 꼭 알릴 네 가지 (개인정보보호법 15조②, 2026-12-01). 처리방침 1·2번과 같게 고칠 것
const PRIVACY_NOTICE = [
  ["목적", "회원 확인과 로그인 유지, 게시판 운영, 부정 이용 방지, 꼭 필요한 알림(유출 통지 등)에 씁니다. 광고 메일은 보내지 않습니다."],
  ["항목", "소셜 계정 번호·이름·이메일·프로필 사진 주소(이메일 가입은 이메일·비밀번호 해시), 닉네임, 동의 시각, 로그인 시각·접속 IP를 받습니다."],
  ["보유", "탈퇴할 때까지 보관합니다. 닉네임은 남긴 글·댓글이 지워질 때까지, 로그인 기록은 180일, 백업본은 4주 동안 남습니다."],
  ["거부", "동의하지 않을 수 있습니다. 동의하지 않으면 가입할 수 없지만, 댓글과 성적표는 가입 없이 이용할 수 있습니다."],
] as const;

export default function NicknameForm({ next }: { next: string }) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [agree, setAgree] = useState<Record<Key, boolean>>({ terms: false, privacy: false, age: false });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const all = ITEMS.every((i) => agree[i.key]);
  return (
    <form
      className="box"
      style={{ marginTop: 14 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!all) return;
        setBusy(true); setMsg("");
        const res = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nickname: nick, agree }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        setBusy(false);
        if (res?.ok) { router.replace(next); router.refresh(); } else if (res && res.status < 500) setMsg(data.error || "");
      }}
    >
      <label className="small" style={{ display: "flex", flexDirection: "column", gap: 4 }}>닉네임
        <input className="input" value={nick} maxLength={12} placeholder="한글·영문·숫자 2~12자" onChange={(e) => setNick(e.target.value)} autoFocus />
      </label>
      <div className="agree">
        <label className="agree-all">
          <input type="checkbox" checked={all} onChange={(e) => setAgree({ terms: e.target.checked, privacy: e.target.checked, age: e.target.checked })} />
          <b>모두 동의</b>
        </label>
        {ITEMS.map((i) => (
          <Fragment key={i.key}>
            <label>
              <input type="checkbox" checked={agree[i.key]} onChange={(e) => setAgree({ ...agree, [i.key]: e.target.checked })} />
              <span>{i.label}</span>
            </label>
            {i.key === "privacy" && (
              <dl className="agree-notice small" aria-label="개인정보 수집·이용 내용">
                {PRIVACY_NOTICE.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            )}
          </Fragment>
        ))}
      </div>
      <button type="submit" className="btn yellow" disabled={busy || !all || nick.trim().length < 2} style={{ minHeight: 48 }}>가입</button>
      {msg && <span className="err" role="alert">{msg}</span>}
    </form>
  );
}

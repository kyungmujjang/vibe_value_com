-- VIBEL 서비스 DB (Supabase 프로젝트 "VIBEL", 서울). 2026-11-27.
-- 실행: Supabase → SQL Editor → 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 안전하게 짰음(if not exists·drop policy if exists).
--
-- 원칙
-- 1. 모든 표 RLS 켬. 브라우저(anon·authenticated)에는 "읽기"만, 그것도 필요한 열만 준다.
-- 2. 쓰기(글·댓글·추천·점수 카드)는 우리 서버(Next.js 서버 코드, secret 키)만 한다.
--    이유: 비회원 댓글은 캡차·연속 작성 제한·비밀번호 해시·IP 처리가 필요하고, 점수 글은 주인 인증을 서버에서 확인해야 함.
--    → 브라우저에서 표에 직접 쓰는 길이 아예 없음 (이 서비스가 점검하는 6번 구멍을 우리가 만들지 않기).
-- 3. 개인정보 최소: 회원은 로그인 식별자(auth.users)와 닉네임만. 비회원 댓글은 IP 해시(남용 막기·같은 사람 번호 잇기)만, 화면엔 글 안 댓글 순서 번호(손님1),
--    원본 IP는 DB에 저장하지 않음. 비밀번호는 해시만.

-- ── 회원 닉네임 ─────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null unique check (char_length(nickname) between 2 and 12),
  agreed_at timestamptz,                     -- 가입 때 필수 동의(약관·개인정보 수집·이용·만 14세) 시각 (2026-11-29)
  terms_version text check (char_length(terms_version) <= 20), -- 동의한 약관 판 (lib/session TERMS_VERSION)
  created_at timestamptz not null default now()
);
-- 이미 만든 DB에 더하기 (2026-11-29): 위 두 열. 공개 키 읽기 권한은 (id, nickname)만이라 이 열은 브라우저에 안 보임
alter table public.profiles add column if not exists agreed_at timestamptz;
alter table public.profiles add column if not exists terms_version text check (char_length(terms_version) <= 20);

-- ── 점수 카드 (점수 글에 붙음) — 점수·분야별 개수만, 구체적인 구멍 내용은 넣지 않음 ──
create table if not exists public.score_cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  target_host text,                          -- 주인 인증한 배포 주소의 호스트 (코드 입력이면 null)
  verified boolean not null default false,   -- 주인 인증했는지
  score int check (score between 0 and 100), -- 무료 점수 (보류면 null)
  security int check (security between 0 and 100),  -- 정밀 점검일 때만
  quality int check (quality between 0 and 100),
  prev_score int check (prev_score between 0 and 100), -- 지난번 점수 (41→88 표시용)
  scope text not null check (char_length(scope) <= 80), -- "놓치기 쉬운 18가지 중 10가지"
  by_group jsonb not null default '{}'::jsonb,           -- {"웹 배포": 1} 처럼 분야별 개수만
  created_at timestamptz not null default now()
);

-- ── 글 (회원만) ─────────────────────────────────────────────
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  author_id uuid not null references public.profiles(id) on delete cascade,
  head text not null check (head in ('잡담', '질문', '정보', '자랑', '점수')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) <= 10000),
  score_card_id uuid references public.score_cards(id) on delete set null,
  views int not null default 0,
  up int not null default 0,
  down int not null default 0,
  comment_count int not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (head <> '점수' or score_card_id is not null)
);
create index if not exists posts_list on public.posts (created_at desc) where deleted_at is null;
create index if not exists posts_best on public.posts (up desc, created_at desc) where deleted_at is null;

-- ── 댓글 (회원 또는 비회원) ─────────────────────────────────
create table if not exists public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null, -- 회원이면
  anon_nick text check (char_length(anon_nick) between 1 and 12),  -- 비회원이면 (기본 손님)
  anon_no int check (anon_no > 0),                                  -- 비회원 번호: 이 글에 먼저 단 순서 (손님1). 트리거가 매김
  anon_pw_hash text,                                                -- 비회원 수정·삭제용 (해시만)
  ip_hash text,                                                     -- 연속 작성 제한용 (해시만, 표시 안 함)
  body text not null check (char_length(body) between 1 and 400),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check ((author_id is null) <> (anon_nick is null)),
  check (author_id is not null or (anon_pw_hash is not null and anon_no is not null))
);
create index if not exists comments_by_post on public.comments (post_id, created_at) where deleted_at is null;

-- ── 추천·비추 (한 사람 한 번) ───────────────────────────────
create table if not exists public.votes (
  post_id bigint not null references public.posts(id) on delete cascade,
  voter_key text not null,  -- 회원: 'u:' || id, 비회원: 'ip:' || IP 해시
  kind smallint not null check (kind in (1, -1)),
  created_at timestamptz not null default now(),
  primary key (post_id, voter_key)
);

-- ── RLS: 전부 켬 ────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.score_cards enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.votes enable row level security;

-- 브라우저 권한은 읽기만, 필요한 열만 (자동 권한 부여는 꺼 둔 프로젝트라 직접 준다)
revoke all on public.profiles, public.score_cards, public.posts, public.comments, public.votes from anon, authenticated;
grant select (id, nickname) on public.profiles to anon, authenticated;
grant select (id, owner_id, target_host, verified, score, security, quality, prev_score, scope, by_group, created_at)
  on public.score_cards to anon, authenticated;
grant select (id, author_id, head, title, body, score_card_id, views, up, down, comment_count, created_at)
  on public.posts to anon, authenticated;
grant select (id, post_id, author_id, anon_nick, anon_no, body, created_at)   -- 비밀번호·IP 해시 열은 안 줌
  on public.comments to anon, authenticated;
-- votes는 브라우저에 아무것도 안 줌 (누가 추천했는지 비공개)

-- 서버(secret 키 = service_role) 쓰기 권한. 자동 권한을 꺼 둔 프로젝트라 service_role도 직접 줘야 함
-- (2026-11-28 배포본 닉네임 "저장 실패"의 원인 — 빠뜨렸었음)
grant select, insert, update, delete on public.profiles, public.score_cards, public.posts, public.comments, public.votes to service_role;
grant usage, select on all sequences in schema public to service_role;

drop policy if exists "닉네임 읽기" on public.profiles;
create policy "닉네임 읽기" on public.profiles for select to anon, authenticated using (true);

drop policy if exists "점수 카드 읽기" on public.score_cards;
create policy "점수 카드 읽기" on public.score_cards for select to anon, authenticated using (true);

drop policy if exists "지운 글 빼고 읽기" on public.posts;
create policy "지운 글 빼고 읽기" on public.posts for select to anon, authenticated using (deleted_at is null);

drop policy if exists "지운 댓글 빼고 읽기" on public.comments;
create policy "지운 댓글 빼고 읽기" on public.comments for select to anon, authenticated using (deleted_at is null);

-- insert·update·delete 정책은 일부러 없음 → 브라우저에서는 쓸 수 없고, 서버의 secret 키만 씀 (RLS를 우회하는 키라 서버 환경 변수에만 둠).

-- ── 하루 이용 횟수 제한 (2026-11-28) ─────────────────────────────
-- 무료 점수 내기 IP당 하루 3번. 서버리스는 서버마다 메모리가 따로라 DB에서 센다.
-- key = 용도 + IP 해시(HMAC). 원본 IP는 넣지 않음. 이틀 지난 줄은 부를 때마다 지움(처리방침 2번).
create table if not exists public.rate_limits (
  key   text not null check (char_length(key) <= 128),
  day   date not null,
  count int  not null default 0,
  primary key (key, day)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

create or replace function public.bump_limit(p_key text, p_limit int) returns boolean
language plpgsql security invoker set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  c int;
begin
  delete from public.rate_limits where day < d - 1;
  insert into public.rate_limits as r (key, day, count) values (p_key, d, 1)
    on conflict (key, day) do update set count = r.count + 1
    returning r.count into c;
  return c <= p_limit;
end $$;
revoke all on function public.bump_limit(text, int) from public, anon, authenticated;
grant execute on function public.bump_limit(text, int) to service_role;

-- ── 신고 (2026-11-28) ───────────────────────────────────────
-- 비회원도 신고 가능. 같은 사람(IP 해시)은 같은 대상에 한 번. 90일 지난 기록은 새 신고 때 지움(처리방침 2번).
-- 자동 가림은 안 함 (IP만 바꾸면 여러 명인 척 남의 글을 가릴 수 있음) → 운영자가 이 표를 보고 처리.
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  target text not null check (target in ('post', 'comment')),
  target_id bigint not null,
  reason text not null check (reason in ('스팸·광고', '욕설·혐오', '개인정보·비밀 키', '남의 앱 점수', '기타')),
  reporter_key text not null check (char_length(reporter_key) <= 128),  -- 'ip:' || IP 해시 (원본 IP 아님)
  created_at timestamptz not null default now(),
  unique (target, target_id, reporter_key)
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select, insert, delete on public.reports to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ── 추천·비추 한 번에 세기 (2026-11-28, 같은 날 "한 번 더 누르면 취소"로 바꿈) ──
-- 처음 누름 → 'added', 같은 쪽 다시 → 'removed'(취소), 반대쪽 → 'switched'. votes 줄과 posts.up/down을 한 함수 안에서 맞춤.
create or replace function public.cast_vote(p_post bigint, p_voter text, p_kind smallint) returns text
language plpgsql security invoker set search_path = public as $$
declare
  prev smallint;
begin
  if not exists (select 1 from public.posts where id = p_post and deleted_at is null) then
    return 'nopost';
  end if;
  select kind into prev from public.votes where post_id = p_post and voter_key = p_voter for update;
  if prev is null then
    insert into public.votes (post_id, voter_key, kind) values (p_post, p_voter, p_kind);
    update public.posts set up = up + (p_kind = 1)::int, down = down + (p_kind = -1)::int where id = p_post;
    return 'added';
  elsif prev = p_kind then
    delete from public.votes where post_id = p_post and voter_key = p_voter;
    update public.posts set up = greatest(0, up - (p_kind = 1)::int), down = greatest(0, down - (p_kind = -1)::int) where id = p_post;
    return 'removed';
  else
    update public.votes set kind = p_kind, created_at = now() where post_id = p_post and voter_key = p_voter;
    update public.posts set up = greatest(0, up + case when p_kind = 1 then 1 else -1 end),
                            down = greatest(0, down + case when p_kind = -1 then 1 else -1 end) where id = p_post;
    return 'switched';
  end if;
exception when unique_violation then
  return 'dup';
end $$;
revoke all on function public.cast_vote(bigint, text, smallint) from public, anon, authenticated;
grant execute on function public.cast_vote(bigint, text, smallint) to service_role;

-- 비회원 번호 매기기: 같은 글에서 같은 IP 해시면 같은 번호, 처음이면 다음 번호.
-- 저장하는 순간(같은 거래 안) 글마다 잠금을 걸어 두 사람이 동시에 써도 번호가 안 겹침.
create or replace function public.set_anon_no() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.author_id is null then
    perform pg_advisory_xact_lock(new.post_id);
    select c.anon_no into new.anon_no from public.comments c
      where c.post_id = new.post_id and c.ip_hash = new.ip_hash and c.anon_no is not null order by c.id limit 1;
    if new.anon_no is null then
      select coalesce(max(c.anon_no), 0) + 1 into new.anon_no from public.comments c where c.post_id = new.post_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists comments_anon_no on public.comments;
create trigger comments_anon_no before insert on public.comments for each row execute function public.set_anon_no();
revoke all on function public.set_anon_no() from public, anon, authenticated;

-- ── 옮기기 (2026-11-29): IP 앞 두 자리 → 글 안 순서 번호 ────
-- 이미 만든 DB에서 위 함수·트리거와 함께 한 번만 실행. 새 DB는 표 정의에 이미 반영돼 있어 필요 없음.
-- alter table public.comments add column if not exists anon_no int check (anon_no > 0);
-- with f as (select post_id, ip_hash, min(id) first_id from public.comments where author_id is null group by post_id, ip_hash),
--      n as (select post_id, ip_hash, row_number() over (partition by post_id order by first_id) no from f)
-- update public.comments c set anon_no = n.no from n
--   where c.author_id is null and c.post_id = n.post_id and c.ip_hash is not distinct from n.ip_hash;
-- alter table public.comments drop column if exists ip_prefix;   -- 이 열이 든 검사 조건도 같이 지워짐
-- alter table public.comments add constraint comments_anon_needs_no check (author_id is not null or (anon_pw_hash is not null and anon_no is not null));
-- grant select (anon_no) on public.comments to anon, authenticated;
-- update public.comments set anon_nick = '손님' where anon_nick = 'ㅇㅇ';   -- 기본 이름 ㅇㅇ → 손님
-- notify pgrst, 'reload schema';

-- ═══ 2026-11-29: 점수 카드 → 등급, 앱 게시판, 가입 안 마친 로그인 30일 삭제 ═══
-- 순서 주의: 이 부분을 먼저 실행한 뒤에 웹을 배포할 것 (웹이 grades·apps 열을 읽음).

-- ── 점수 카드 = 등급 묶음 (총점 없음). 경보 이름·구멍 내용은 넣지 않고 묶음 이름·등급 글자만 ──
alter table public.score_cards add column if not exists grades jsonb not null default '[]'::jsonb;  -- [{"key":"web","name":"웹 기본 보안","grade":"A"}]
alter table public.score_cards add column if not exists prev_grades jsonb;                          -- {"web":"B"} 고치기 전 (F → A 표시용)
grant select (grades, prev_grades) on public.score_cards to anon, authenticated;

-- ── 앱 게시판: 글(posts) 한 줄 + 앱 정보(apps) 한 줄. 추천·댓글·신고는 글 것을 그대로 씀 ──
alter table public.posts drop constraint if exists posts_head_check;
alter table public.posts add constraint posts_head_check check (head in ('잡담', '질문', '정보', '자랑', '점수', '앱'));
create table if not exists public.apps (
  post_id bigint primary key references public.posts(id) on delete cascade,
  category text not null check (category in ('게임', '금융', '생산성', '교육', '건강', '생활', '쇼핑', 'AI', '개발 도구', '기타')),
  tagline text not null check (char_length(tagline) between 1 and 60),
  url text check (url is null or (char_length(url) <= 200 and url ~ '^https://')),
  icon text check (icon is null or icon ~ '^[a-z0-9/-]{1,80}\.webp$'),      -- 저장소 경로만 (주소 전체 아님)
  shots text[] not null default '{}' check (cardinality(shots) <= 5),
  maker text not null default 'self' check (maker in ('self', 'intro'))  -- 직접 만듦 / 남의 앱 소개 (소개 글엔 등급 안 붙음)
);
alter table public.apps add column if not exists maker text not null default 'self' check (maker in ('self', 'intro'));
create index if not exists apps_by_category on public.apps (category);
alter table public.apps enable row level security;
revoke all on public.apps from anon, authenticated;
grant select (post_id, category, tagline, url, icon, shots, maker) on public.apps to anon, authenticated;
grant select, insert, update, delete on public.apps to service_role;
drop policy if exists "앱 읽기" on public.apps;
create policy "앱 읽기" on public.apps for select to anon, authenticated using (true);

-- 앱 사진 저장소: 공개 읽기 (주소를 아는 사람은 볼 수 있음), 쓰기는 서버(secret 키)만. 서버가 다시 저장한 webp만, 1장 1MB 이하.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('app-images', 'app-images', true, 1048576, array['image/webp'])
  on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/webp'];

-- ── 가입을 안 마친 로그인 기록(닉네임·동의 없음)은 30일 뒤 삭제 (처리방침 2번) ──
create or replace function public.purge_unfinished_signups() returns int
language plpgsql security definer set search_path = public, auth as $$
declare n int;
begin
  delete from auth.users u
   where u.created_at < now() - interval '30 days'
     and not exists (select 1 from public.profiles p where p.id = u.id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_unfinished_signups() from public, anon, authenticated;
create extension if not exists pg_cron;
select cron.schedule('purge-unfinished-signups', '17 3 * * *', 'select public.purge_unfinished_signups()');  -- 매일 새벽(UTC 3:17)

-- 신고 사유에 '사칭' 추가 (남의 앱을 자기 것처럼 올림)
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason in ('스팸·광고', '욕설·혐오', '개인정보·비밀 키', '남의 앱 점수', '사칭', '기타'));
notify pgrst, 'reload schema';

-- ── 게시판 늘림 (2026-11-29): 도구 후기·협업·구인·공지 말머리. 공지는 운영자만(Vercel ADMIN_NICKNAMES에 든 닉네임) ──
alter table public.posts drop constraint if exists posts_head_check;
alter table public.posts add constraint posts_head_check check (head in ('잡담', '질문', '정보', '후기', '협업', '자랑', '공지', '점수', '앱'));
-- 본인 글 수정 (2026-11-29): 수정한 시각 (화면에 "수정됨")
alter table public.posts add column if not exists edited_at timestamptz;
grant select (edited_at) on public.posts to anon, authenticated;
notify pgrst, 'reload schema';

-- ── 앱 링크 안전 (2026-11-29): 매일 다시 확인한 시각, 링크 숨김(위험·"악성 링크" 신고 3건), 신고 사유 "악성 링크" ──
alter table public.apps add column if not exists link_checked_at timestamptz;
alter table public.apps add column if not exists link_hidden boolean not null default false;
grant select (link_hidden) on public.apps to anon, authenticated;
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason in ('스팸·광고', '욕설·혐오', '개인정보·비밀 키', '남의 앱 점수', '사칭', '악성 링크', '기타'));
notify pgrst, 'reload schema';

-- ── 같은 주소 점검 결과 10분 재사용 (2026-11-29): 서버(secret 키)만 읽고 씀, 10분 지난 줄은 쓸 때마다 지움 ──
create table if not exists public.score_cache (
  key text primary key check (char_length(key) <= 500),
  result jsonb not null,
  at timestamptz not null default now()
);
alter table public.score_cache enable row level security;
revoke all on public.score_cache from anon, authenticated;
grant select, insert, update, delete on public.score_cache to service_role;
notify pgrst, 'reload schema';

-- ── 앱 주인 인증 (2026-11-29): 인증 글자(meta 태그·/.well-known/vibel-verify.txt). 서버만 읽고 씀 ──
create table if not exists public.ownership (
  post_id bigint primary key references public.posts(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  host text not null check (char_length(host) <= 255),
  token text not null check (char_length(token) between 20 and 64),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.ownership enable row level security;
revoke all on public.ownership from anon, authenticated;
grant select, insert, update, delete on public.ownership to service_role;
notify pgrst, 'reload schema';

-- ── 스킬 공유 게시판 (2026-11-30): 말머리 '스킬' 추가. 머지 전에 Supabase SQL Editor에서 먼저 실행 ──
alter table public.posts drop constraint if exists posts_head_check;
alter table public.posts add constraint posts_head_check check (head in ('잡담', '질문', '정보', '후기', '협업', '자랑', '스킬', '공지', '점수', '앱'));
notify pgrst, 'reload schema';

-- ── 악성 링크 AI 검토 (2026-11-30): "악성 링크" 신고 3건 → AI가 보고 위험·모름이면 링크 숨김. 서버만 읽고 씀(공개 키 권한 없음) ──
-- 머지 전에 Supabase SQL Editor에서 먼저 실행 (안 하면 검토 결과 저장이 실패해 링크가 안 숨겨짐)
alter table public.apps add column if not exists link_review text check (char_length(link_review) <= 200);
alter table public.apps add column if not exists link_review_n int;
alter table public.apps add column if not exists link_reviewed_at timestamptz;
notify pgrst, 'reload schema';

-- ── 게시판 정리 (2026-12-01): 잡담 → 자유, 자랑 게시판 없앰. 머지 전에 Supabase SQL Editor에서 먼저 실행 ──
update public.posts set head = '자유' where head in ('잡담', '자랑');
alter table public.posts drop constraint if exists posts_head_check;
alter table public.posts add constraint posts_head_check check (head in ('자유', '질문', '정보', '후기', '협업', '스킬', '공지', '점수', '앱'));
notify pgrst, 'reload schema';

-- ── 도구 후기 게시판 없앰 (2026-12-01): 후기 글은 정보·팁으로. 머지 전에 Supabase SQL Editor에서 먼저 실행 ──
update public.posts set head = '정보' where head = '후기';
alter table public.posts drop constraint if exists posts_head_check;
alter table public.posts add constraint posts_head_check check (head in ('자유', '질문', '정보', '협업', '스킬', '공지', '점수', '앱'));
notify pgrst, 'reload schema';

-- ── 프로젝트 카테고리 "자동화" 추가 (2026-12-01): 매크로·크롤러·봇·시트 자동화. 머지 전에 Supabase SQL Editor에서 먼저 실행 ──
alter table public.apps drop constraint if exists apps_category_check;
alter table public.apps add constraint apps_category_check check (category in ('게임', '금융', '생산성', '자동화', '교육', '건강', '생활', '쇼핑', 'AI', '개발 도구', '기타'));
notify pgrst, 'reload schema';

-- ── 일반 글 사진 (2026-12-01): 글마다 사진 최대 5장, 저장소 경로만(app-images 버킷, 서버만 씀). 머지 전에 Supabase SQL Editor에서 먼저 실행 ──
alter table public.posts add column if not exists images text[] not null default '{}' check (cardinality(images) <= 5);
grant select (images) on public.posts to anon, authenticated;
notify pgrst, 'reload schema';

-- ── LLM 월 예산 (2026-12-01): 운영자가 /reports(운영) 화면에서 언제든 바꿈. 서버만 읽고 씀 ──
-- llm_budget = 한 줄(id=1)짜리 설정, llm_usage = 달마다 쓴 금액(달러, 한국 시간 기준 달). 머지 전에 Supabase SQL Editor에서 먼저 실행
create table if not exists public.llm_budget (
  id int primary key default 1 check (id = 1),
  monthly_usd numeric(8,2) not null default 1 check (monthly_usd >= 0 and monthly_usd <= 500),
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into public.llm_budget (id) values (1) on conflict (id) do nothing;
create table if not exists public.llm_usage (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  usd numeric(12,6) not null default 0
);
alter table public.llm_budget enable row level security;
alter table public.llm_usage enable row level security;
revoke all on public.llm_budget, public.llm_usage from anon, authenticated;
grant select, insert, update on public.llm_budget, public.llm_usage to service_role;
-- 쓴 금액을 한 번에 더함 (여러 서버가 동시에 더해도 안 섞이게)
create or replace function public.add_llm_usage(p_month text, p_usd numeric) returns numeric
language sql security invoker set search_path = public as $$
  insert into public.llm_usage as u (month, usd) values (p_month, greatest(p_usd, 0))
  on conflict (month) do update set usd = u.usd + greatest(excluded.usd, 0)
  returning usd;
$$;
revoke all on function public.add_llm_usage(text, numeric) from public, anon, authenticated;
grant execute on function public.add_llm_usage(text, numeric) to service_role;
notify pgrst, 'reload schema';

-- ── 로그인 기록 180일 (2026-12-01, 처리방침 2번): Supabase 인증 기록(접속 IP 포함)은 기본으로 안 지워지므로 매일 정리. 머지 전에 SQL Editor에서 먼저 실행 ──
create or replace function public.purge_auth_logs() returns int
language plpgsql security definer set search_path = public, auth as $$
declare n int := 0; m int := 0;
begin
  delete from auth.audit_log_entries where created_at < now() - interval '180 days';
  get diagnostics n = row_count;
  delete from auth.sessions where coalesce(updated_at, created_at) < now() - interval '180 days';
  get diagnostics m = row_count;
  return n + m;
end $$;
revoke all on function public.purge_auth_logs() from public, anon, authenticated;
select cron.schedule('purge-auth-logs', '27 3 * * *', 'select public.purge_auth_logs()');  -- 매일 새벽(UTC 3:27)

-- ═══ 2026-12-01: 약관·처리방침 구멍 정리. 머지 전에 Supabase SQL Editor에서 먼저 실행 ═══
-- (거꾸로 하면 탈퇴 때 그 사람 글이 전부 지워짐 — 옛 규칙 on delete cascade)

-- ① 탈퇴해도 글·사진·남의 댓글은 남기고 작성자만 비움(화면 "탈퇴")
alter table public.posts alter column author_id drop not null;
alter table public.posts drop constraint if exists posts_author_id_fkey;
alter table public.posts add constraint posts_author_id_fkey foreign key (author_id) references public.profiles(id) on delete set null;
-- 댓글: 회원 댓글은 작성자만 비움. 옛 검사(회원·비회원 중 하나는 꼭 있음)가 탈퇴를 막으므로 바꿈
do $$ declare r record; begin
  for r in select conname from pg_constraint
           where conrelid = 'public.comments'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%anon_nick%' and pg_get_constraintdef(oid) not like '%char_length%'
  loop execute format('alter table public.comments drop constraint %I', r.conname); end loop;
  for r in select conname from pg_constraint
           where conrelid = 'public.comments'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%anon_pw_hash%'
  loop execute format('alter table public.comments drop constraint %I', r.conname); end loop;
end $$;
-- 비회원 댓글이면 비밀번호 해시·번호 필수, 회원(또는 탈퇴한 회원) 댓글이면 비회원 칸 없음
alter table public.comments add constraint comments_who check (
  (anon_nick is null and anon_pw_hash is null) or (author_id is null and anon_pw_hash is not null and anon_no is not null));

-- ② 기간이 지난 기록은 새 요청이 없어도 지움 (처리방침 2번의 숫자 그대로)
create or replace function public.purge_expired() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; m int;
begin
  delete from public.score_cache where at < now() - interval '10 minutes';
  get diagnostics m = row_count; n := n + m;
  delete from public.reports where created_at < now() - interval '90 days';
  get diagnostics m = row_count; n := n + m;
  delete from public.rate_limits where day < (now() at time zone 'Asia/Seoul')::date - 1;
  get diagnostics m = row_count; n := n + m;
  return n;
end $$;
revoke all on function public.purge_expired() from public, anon, authenticated;
select cron.schedule('purge-expired', '*/10 * * * *', 'select public.purge_expired()');  -- 10분마다
notify pgrst, 'reload schema';

-- ── 닉네임 바꾸기 (2026-12-01): 30일에 한 번, 바꾼 시각. 서버만 읽음(공개 키 권한 없음). 머지 전에 SQL Editor에서 먼저 실행 ──
alter table public.profiles add column if not exists nickname_changed_at timestamptz;
notify pgrst, 'reload schema';

-- ── 인증·재설정 메일 수 (2026-12-01): 운영 화면에 Resend 무료 한도(하루 100·달 3,000) 대비 표시. 사람 정보 없음, 날짜별 개수만 ──
-- 우리 서버가 Supabase에 메일을 요청한 횟수(있는 이메일인지 몰라 실제 발송보다 많을 수 있음 = 넉넉한 어림). 40일 지난 줄은 셀 때 지움. 머지 전에 SQL Editor에서 먼저 실행
create table if not exists public.mail_usage (
  day date primary key,
  n int not null default 0
);
alter table public.mail_usage enable row level security;
revoke all on public.mail_usage from anon, authenticated;
grant select, insert, update, delete on public.mail_usage to service_role;
create or replace function public.bump_mail() returns int
language plpgsql security invoker set search_path = public as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; c int;
begin
  delete from public.mail_usage where day < d - 40;
  insert into public.mail_usage as m (day, n) values (d, 1) on conflict (day) do update set n = m.n + 1 returning m.n into c;
  return c;
end $$;
revoke all on function public.bump_mail() from public, anon, authenticated;
grant execute on function public.bump_mail() to service_role;
notify pgrst, 'reload schema';

-- ── 사이트 알림 띠 (2026-12-02): 운영자가 운영 화면에서 한 줄 쓰고 켜고 끔 → 모든 화면 맨 위 버건디 띠 (사고·점검·서비스 종료 공지). 서버만 읽고 씀. 머지 전에 SQL Editor에서 먼저 실행 ──
create table if not exists public.site_notice (
  id int primary key default 1 check (id = 1),
  text text not null default '' check (char_length(text) <= 120),
  link text check (link is null or (char_length(link) <= 200 and link ~ '^/')),   -- 우리 사이트 안 주소만 (예: /p/123)
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.site_notice (id) values (1) on conflict (id) do nothing;
alter table public.site_notice enable row level security;
revoke all on public.site_notice from anon, authenticated;
grant select, insert, update on public.site_notice to service_role;
notify pgrst, 'reload schema';

-- ── 회원 이용 정지 (2026-12-02 사용자): 운영자가 닉네임을 눌러 30분·1일·30일·영구. 서버만 읽고 씀. 머지 전에 SQL Editor에서 먼저 실행 ──
-- 정지 중엔 글·댓글·추천·신고·닉네임 바꾸기 막힘(읽기·내 글 삭제·탈퇴는 됨). 끝나거나 풀린 지 1년 지난 기록은 매일 지움(처리방침 2번), 탈퇴하면 같이 지워짐.
create table if not exists public.bans (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  until timestamptz,                                   -- null = 영구
  reason text not null check (reason in ('스팸·광고', '욕설·혐오', '개인정보·비밀 키', '사칭', '악성 링크', '기타')),
  created_at timestamptz not null default now(),
  created_by text check (char_length(created_by) <= 40), -- 정지한 운영자 닉네임
  lifted_at timestamptz                                -- 운영자가 푼 시각
);
create index if not exists bans_user on public.bans (user_id, created_at desc);
alter table public.bans enable row level security;
revoke all on public.bans from anon, authenticated;
grant select, insert, update, delete on public.bans to service_role;
grant usage, select on all sequences in schema public to service_role;
create or replace function public.purge_old_bans() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.bans where coalesce(lifted_at, until) < now() - interval '1 year';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_old_bans() from public, anon, authenticated;
select cron.schedule('purge-old-bans', '37 3 * * *', 'select public.purge_old_bans()');  -- 매일 새벽(UTC 3:37)
notify pgrst, 'reload schema';

-- ── 손님(비회원) 이용 정지 (2026-12-02 사용자): 계정이 없으니 IP 해시로. 그 IP에서 손님 댓글·추천·신고가 막힘(로그인한 회원은 IP로 안 막음 — 학교·회사 같은 IP). 머지 전에 SQL Editor에서 먼저 실행 ──
alter table public.bans alter column user_id drop not null;
alter table public.bans add column if not exists ip_hash text check (ip_hash is null or char_length(ip_hash) <= 128);   -- 손님: IP 해시(원본 IP 아님)
alter table public.bans add column if not exists label text check (label is null or char_length(label) <= 20);        -- 운영 화면 표시용 손님 닉네임
alter table public.bans drop constraint if exists bans_who;
alter table public.bans add constraint bans_who check ((user_id is null) <> (ip_hash is null));
create index if not exists bans_ip on public.bans (ip_hash, created_at desc) where ip_hash is not null;
notify pgrst, 'reload schema';

-- ── 첫 화면 배너 1번 (2026-12-02 사용자): 운영자가 맨 앞 배너(A·B)를 고름. 머지 전에 SQL Editor에서 먼저 실행 ──
-- 칸이 없어도 화면은 기본 순서(A 먼저)로 나옴 — 운영 화면에서 바꾸기만 실패.
alter table public.site_notice add column if not exists banner_first text not null default 'A' check (banner_first in ('A', 'B'));
notify pgrst, 'reload schema';

-- ── 댓글의 댓글(답글) (2026-12-02 사용자): 한 단계만. 머지 전에 SQL Editor에서 먼저 실행 ──
-- 원래 댓글 번호만 적음(외래 키 없음): 원래 댓글을 지워도 답글은 남고 그 자리에 "삭제된 댓글입니다". 답글에 답하면 서버가 원래 댓글로 붙임.
alter table public.comments add column if not exists parent_id bigint check (parent_id is null or parent_id > 0);
create index if not exists comments_parent on public.comments (parent_id) where parent_id is not null;
grant select (parent_id) on public.comments to anon, authenticated;
notify pgrst, 'reload schema';

-- ── 탈퇴해도 닉네임은 남김 (2026-12-02 사용자). 머지 전에 SQL Editor에서 먼저 실행 ──
-- 탈퇴 직전에 서버가 남는 글·댓글에 닉네임을 적어 둠(author_nick, 화면엔 닉네임 그대로).
-- 그 닉네임은 30일 동안 다른 사람이 가입·변경으로 못 씀(nickname_holds) — 바로 가져가 그 사람인 척하지 않게. 끝난 묶음은 매일 지움.
alter table public.posts add column if not exists author_nick text check (author_nick is null or char_length(author_nick) <= 12);
alter table public.comments add column if not exists author_nick text check (author_nick is null or char_length(author_nick) <= 12);
grant select (author_nick) on public.posts to anon, authenticated;
grant select (author_nick) on public.comments to anon, authenticated;
create table if not exists public.nickname_holds (
  nickname text primary key check (char_length(nickname) between 1 and 12),
  until timestamptz not null
);
alter table public.nickname_holds enable row level security;
revoke all on public.nickname_holds from anon, authenticated;
grant select, insert, update, delete on public.nickname_holds to service_role;
select cron.schedule('purge-nickname-holds', '41 19 * * *', $$delete from public.nickname_holds where until < now()$$);  -- 매일 04:41 KST
notify pgrst, 'reload schema';

-- ── 게시판마다 공지 (2026-12-02 사용자). 머지 전에 SQL Editor에서 먼저 실행 ──
-- 공지 글(head = '공지')이 맨 위에 걸릴 게시판. null = 전체글. 공지 게시판엔 모든 공지가 모임.
alter table public.posts add column if not exists notice_board text check (notice_board is null or notice_board in ('자유', '질문', '정보', '협업', '스킬', '앱'));
grant select (notice_board) on public.posts to anon, authenticated;
create index if not exists posts_notice on public.posts (notice_board, created_at desc) where head = '공지';
notify pgrst, 'reload schema';

-- ── 댓글 고친 시각 (2026-12-02 사용자: 글·댓글 언제든 수정 + 고친 시각 표시). 머지 전에 SQL Editor에서 먼저 실행 ──
alter table public.comments add column if not exists edited_at timestamptz;
grant select (edited_at) on public.comments to anon, authenticated;
notify pgrst, 'reload schema';

-- ── 조회수 (2026-12-02 사용자: 글을 열면 올라가게). 머지 전에 SQL Editor에서 먼저 실행 ──
-- 서버(secret 키)만 부름. 같은 사람·같은 글은 서버가 30분에 한 번만 부름.
create or replace function public.bump_view(p_post bigint) returns void
language sql security definer set search_path = public as $$
  update public.posts set views = views + 1 where id = p_post and deleted_at is null;
$$;
revoke all on function public.bump_view(bigint) from public, anon, authenticated;
grant execute on function public.bump_view(bigint) to service_role;
notify pgrst, 'reload schema';

-- ── 인기글 점수 (2026-12-02 사용자: 조회수도 섞기). 머지 전에 SQL Editor에서 먼저 실행 ──
-- 점수 = 추천 + 조회수 ÷ 20 (lib/post.ts hotScore와 같게). 10점 이상이 인기글, 점수 높은 순.
alter table public.posts add column if not exists hot numeric generated always as (up + views / 20.0) stored;
create index if not exists posts_hot on public.posts (hot desc, created_at desc) where deleted_at is null;
grant select (hot) on public.posts to anon, authenticated;
notify pgrst, 'reload schema';

-- ── 플랫폼 태그 (2026-12-07 사용자: iOS 전용인지 웹인지 보이게, 표시만). 머지 전에 SQL Editor에서 먼저 실행 ──
-- 값은 lib/app.ts PLATFORMS와 같게. 비어 있어도 됨(선택).
alter table public.apps add column if not exists platforms text[] not null default '{}';
alter table public.apps drop constraint if exists apps_platforms_check;
alter table public.apps add constraint apps_platforms_check check (platforms <@ array['웹', 'iOS', 'Android', 'Windows', 'Mac', '크롬 확장', '봇', '기타']::text[]);
grant select (platforms) on public.apps to anon, authenticated;
notify pgrst, 'reload schema';

-- ── Agent Skills 글의 GitHub 저장소 (2026-12-07 사용자). 머지 전에 SQL Editor에서 먼저 실행 ──
-- 웹이 모든 글 목록에서 이 표를 같이 읽음 → 이 SQL 없이 배포하면 글 목록이 안 열림.
-- 공개 저장소의 공개 정보만(이름·설명·별 수·라이선스). 쓰기는 서버(secret 키)만, 글을 지우면 같이 지워짐.
create table if not exists public.post_repos (
  post_id bigint primary key references public.posts(id) on delete cascade,
  full_name text not null check (char_length(full_name) <= 201),
  description text check (char_length(description) <= 200),
  stars int not null default 0 check (stars >= 0),
  license text check (char_length(license) <= 40),
  checked_at timestamptz not null default now()
);
create index if not exists post_repos_checked on public.post_repos (checked_at);
alter table public.post_repos enable row level security;
revoke all on public.post_repos from anon, authenticated;
grant select (post_id, full_name, description, stars, license) on public.post_repos to anon, authenticated;
grant select, insert, update, delete on public.post_repos to service_role;
drop policy if exists "저장소 읽기" on public.post_repos;
create policy "저장소 읽기" on public.post_repos for select to anon, authenticated using (true);
notify pgrst, 'reload schema';

-- ── AI 코딩 도구 묶음 (2026-12-08): 규칙·프롬프트(규칙)·MCP 게시판 추가. 머지 전에 Supabase SQL Editor에서 먼저 실행 ──
alter table public.posts drop constraint if exists posts_head_check;
alter table public.posts add constraint posts_head_check check (head in ('자유', '질문', '정보', '협업', '스킬', '규칙', 'MCP', '공지', '점수', '앱'));
alter table public.posts drop constraint if exists posts_notice_board_check;
alter table public.posts add constraint posts_notice_board_check check (notice_board is null or notice_board in ('자유', '질문', '정보', '협업', '스킬', '규칙', 'MCP', '앱'));
notify pgrst, 'reload schema';

-- ── 로컬 LLM 게시판 (2026-12-11, 말머리 '로컬'). 머지 전에 Supabase SQL Editor에서 먼저 실행 ──
alter table public.posts drop constraint if exists posts_head_check;
alter table public.posts add constraint posts_head_check check (head in ('자유', '질문', '정보', '협업', '스킬', '규칙', 'MCP', '로컬', '공지', '점수', '앱'));
alter table public.posts drop constraint if exists posts_notice_board_check;
alter table public.posts add constraint posts_notice_board_check check (notice_board is null or notice_board in ('자유', '질문', '정보', '협업', '스킬', '규칙', 'MCP', '로컬', '앱'));
notify pgrst, 'reload schema';

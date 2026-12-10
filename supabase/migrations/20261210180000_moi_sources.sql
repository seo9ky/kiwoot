-- 43. 모이 모으기 넓히기 · 모이 배지 · 주간 인기 프로필(12/10 석이, 노션 '둥지지킴이 (관리감독) 기획 및 기술' 6절)
--
-- 노션 6절: 모이는 리포트 맨 끝 '모이 받기'(41번), 출석, 공감(하루 상한), 투표로 모아요. 채팅 개수나 매매로는 주지 않아요.
--           쓰는 곳은 배지와 커뮤니티 탭 주간 인기 프로필이에요. 현금화 · 유료 열람은 없어요.
--
-- 바뀌는 것
--   1 설정값 'moi'(app_settings): 공감 하루 상한 10 · 배지 기간 30일 · 배지 비율 15명 중 1명 · 배지 최소 10 · 인기 프로필 7일(모두 가안)
--   2 moi_events 표: 출석(하루 한 번, 서울 날짜) · 투표(둥지마다 처음 한 표에 한 번)로 받은 모이. 이용자 · 종류 · 대상마다 한 줄
--   3 votes에 넣을 때 투표 모이를 남기는 트리거, 그리고 이미 있는 표로 한 번 채우기(둥지마다 처음 표의 시각)
--   4 moi_attend(): 로그인한 본인의 오늘 출석 모이(이미 받았으면 already)
--   5 my_moi(): 모양을 넓혀요. earned(모이 받기 + 출석 + 투표) · received(내 채팅이 받은 공감, 하루 상한) · total 그대로에 report · attend · vote를 더해요
--   6 moi_badges 표와 refresh_moi_badges()(5분마다 Cron): 최근 30일 모이 · 최근 7일 모이 · 배지.
--      배지는 최근 30일 모이가 10개 이상이고 모이 순위가 모이를 받은 사람의 15분의 1 안에 들 때예요(상대 기준이라 15명 중 1명꼴).
--   7 chat_line_info() · my_profile_home()의 배지를 moi_badges에서 읽어요(모양 같음)
--   8 weekly_popular_profiles(): 최근 7일 모이가 많은 프로필(닉네임 · 그림 · 모이 수 · 배지). 로그인 없이 읽어요
--
-- 모이 수는 모두 줄을 넣고 SQL이 세요(루트 CLAUDE.md 3절 8번). 모이는 신호 · 투표 결과 계산에 쓰지 않아요.
-- 지우는 SQL 없어요(drop · truncate · delete 없음). 배지 표는 지우지 않고 덮어써요.

-- ── 1 설정값 ─────────────────────────────────────────────────────────
insert into public.app_settings (key, value) values ('moi', jsonb_build_object(
  'feed_daily_cap', 10,
  'badge_days', 30,
  'badge_every', 15,
  'badge_min', 10,
  'popular_days', 7
))
on conflict (key) do nothing;
comment on table public.app_settings is
  '서비스 설정(서버만). crowd: 가상 이용자 활동 엔진(가안). keeper: 둥지 지킴이 조치 단계 · 레드라인 · 선거 기간 · 과열 기준. moi: 공감 하루 상한 · 배지 · 인기 프로필(가안)';

create function public.moi_setting(p_key text, p_default integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(coalesce(
    (select (value ->> p_key)::integer from public.app_settings
      where key = 'moi' and jsonb_typeof(value -> p_key) = 'number'),
    p_default), 1);
$$;
revoke execute on function public.moi_setting(text, integer) from public, anon, authenticated;

-- ── 2 출석 · 투표 모이 ──────────────────────────────────────────────────
create table public.moi_events (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('attend', 'vote')),
  ref        text        not null,
  amount     integer     not null default 1 check (amount > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);
create index moi_events_created_idx on public.moi_events (created_at);
alter table public.moi_events enable row level security;
comment on table public.moi_events is
  '출석(ref = 서울 날짜) · 투표(ref = 둥지 번호)로 받은 모이(12/10, 노션 6절, 가안). 화면은 moi_attend() · my_moi()로만 다뤄요';
-- 정책 · GRANT를 두지 않아요(함수로만).

-- ── 3 투표 모이: 둥지마다 처음 한 표에 한 번 ─────────────────────────────────
create function public.moi_on_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.moi_events (user_id, kind, ref, amount, created_at)
  values (new.user_id, 'vote', new.nest_id::text, 1, coalesce(new.created_at, now()))
  on conflict (user_id, kind, ref) do nothing;
  return new;
end;
$$;
revoke execute on function public.moi_on_vote() from public, anon, authenticated;
create trigger votes_moi after insert on public.votes
  for each row execute function public.moi_on_vote();

insert into public.moi_events (user_id, kind, ref, amount, created_at)
select v.user_id, 'vote', v.nest_id::text, 1, min(v.created_at)
  from public.votes v
 group by v.user_id, v.nest_id
on conflict (user_id, kind, ref) do nothing;

-- ── 4 출석 ──────────────────────────────────────────────────────────
-- 돌려주는 값: {ok, code, moi?}. code: done(오늘 처음) · already · not_signed_in
create function public.moi_attend()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_done integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  insert into public.moi_events (user_id, kind, ref, amount)
  values (v_uid, 'attend', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'), 1)
  on conflict (user_id, kind, ref) do nothing;
  get diagnostics v_done = row_count;
  return jsonb_build_object('ok', true, 'code', case when v_done > 0 then 'done' else 'already' end,
                            'moi', (public.my_moi() ->> 'total')::bigint);
end;
$$;
revoke execute on function public.moi_attend() from public, anon;
grant execute on function public.moi_attend() to authenticated;

-- ── 5 모이 세기(내부용): 기간 안(p_since 뒤)의 모이를 종류마다 ───────────────────
-- 공감은 내 채팅이 받은 모이(chat_feeds)를 서울 날짜마다 세어 하루 상한까지만 넣어요.
create function public.moi_count(p_user_id uuid, p_since timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'report', r.n, 'attend', a.n, 'vote', v.n, 'received', f.n,
    'earned', r.n + a.n + v.n, 'total', r.n + a.n + v.n + f.n)
    from (select coalesce(sum(w.amount), 0)::bigint as n from public.moi_rewards w
           where w.user_id = p_user_id and w.created_at > p_since) r,
         (select coalesce(sum(e.amount), 0)::bigint as n from public.moi_events e
           where e.user_id = p_user_id and e.kind = 'attend' and e.created_at > p_since) a,
         (select coalesce(sum(e.amount), 0)::bigint as n from public.moi_events e
           where e.user_id = p_user_id and e.kind = 'vote' and e.created_at > p_since) v,
         (select coalesce(sum(least(d.n, public.moi_setting('feed_daily_cap', 10))), 0)::bigint as n
            from (select count(*) as n
                    from public.chat_feeds fd
                    join public.chat_messages m on m.id = fd.message_id
                   where m.user_id = p_user_id and fd.created_at > p_since
                   group by (fd.created_at at time zone 'Asia/Seoul')::date) d) f;
$$;
revoke execute on function public.moi_count(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.my_moi()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then null
              else public.moi_count(auth.uid(), '-infinity'::timestamptz) end;
$$;

-- ── 6 배지 · 인기 프로필 표 ─────────────────────────────────────────────
create table public.moi_badges (
  user_id      uuid        primary key references auth.users (id) on delete cascade,
  moi_window   integer     not null default 0,
  moi_week     integer     not null default 0,
  badge        boolean     not null default false,
  refreshed_at timestamptz not null default now()
);
create index moi_badges_week_idx on public.moi_badges (moi_week desc);
alter table public.moi_badges enable row level security;
comment on table public.moi_badges is
  '모이 배지 · 주간 인기 프로필(5분마다 refresh_moi_badges()가 덮어씀, 12/10, 가안). 화면은 chat_line_info() · weekly_popular_profiles()로만 읽어요';
-- 정책 · GRANT를 두지 않아요(함수로만).

create function public.refresh_moi_badges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days  integer := public.moi_setting('badge_days', 30);
  v_week  integer := public.moi_setting('popular_days', 7);
  v_every integer := public.moi_setting('badge_every', 15);
  v_min   integer := public.moi_setting('badge_min', 10);
  v_cap   integer := public.moi_setting('feed_daily_cap', 10);
  v_since timestamptz := now() - make_interval(days => greatest(v_days, v_week));
  v_n     integer;
begin
  with feeds as (
    select m.user_id, (fd.created_at at time zone 'Asia/Seoul')::date as day, count(*) as n
      from public.chat_feeds fd
      join public.chat_messages m on m.id = fd.message_id
     where fd.created_at > v_since
     group by m.user_id, (fd.created_at at time zone 'Asia/Seoul')::date
  ),
  rows as (
    select w.user_id, w.created_at as at, w.amount as n from public.moi_rewards w where w.created_at > v_since
    union all
    select e.user_id, e.created_at, e.amount from public.moi_events e where e.created_at > v_since
    union all
    select f.user_id, (f.day::timestamp at time zone 'Asia/Seoul') + interval '12 hours', least(f.n, v_cap) from feeds f
  ),
  sums as (
    select r.user_id,
           coalesce(sum(r.n) filter (where r.at > now() - make_interval(days => v_days)), 0)::integer as moi_window,
           coalesce(sum(r.n) filter (where r.at > now() - make_interval(days => v_week)), 0)::integer as moi_week
      from rows r
      join public.profiles p on p.id = r.user_id
     group by r.user_id
  ),
  ranked as (
    select s.*,
           row_number() over (order by s.moi_window desc, s.moi_week desc, s.user_id) as rk,
           count(*) filter (where s.moi_window > 0) over () as active
      from sums s
  )
  insert into public.moi_badges (user_id, moi_window, moi_week, badge, refreshed_at)
  select k.user_id, k.moi_window, k.moi_week,
         k.moi_window >= v_min and k.rk <= ceil(k.active::numeric / v_every),
         now()
    from ranked k
  on conflict (user_id) do update
    set moi_window = excluded.moi_window, moi_week = excluded.moi_week,
        badge = excluded.badge, refreshed_at = excluded.refreshed_at;
  get diagnostics v_n = row_count;

  -- 이번에 세지 않은 사람(기간 안 모이가 없음)은 0으로 둬요(지우지 않음).
  update public.moi_badges b
     set moi_window = 0, moi_week = 0, badge = false, refreshed_at = now()
   where b.refreshed_at < now();
  return v_n;
end;
$$;
revoke execute on function public.refresh_moi_badges() from public, anon, authenticated;
grant execute on function public.refresh_moi_badges() to service_role;

-- ── 7 배지를 읽는 곳 ────────────────────────────────────────────────
-- 채팅 줄(31번 모양 그대로): 배지는 moi_badges에서.
create or replace function public.chat_line_info(p_nest_id bigint, p_message_ids bigint[])
returns table (message_id bigint, feeds integer, badge boolean, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with ids as (
    select distinct x.id from unnest(p_message_ids[1:200]) as x(id)
  ),
  msgs as (
    select m.id, m.user_id
      from public.chat_messages m
      join ids on ids.id = m.id
      join public.nests n on n.id = m.nest_id
     where m.nest_id = p_nest_id and m.state in ('shown', 'partly_masked')
       and n.closed_at is null and n.closes_at > now()
  )
  select m.id,
         (select count(*) from public.chat_feeds f where f.message_id = m.id)::integer,
         coalesce(b.badge, false),
         coalesce(m.user_id = auth.uid(), false)
    from msgs m
    left join public.moi_badges b on b.user_id = m.user_id;
$$;

-- 프로필 홈(31번 모양 그대로): feed_badge는 모이 배지(moi_badges)예요.
create or replace function public.my_profile_home()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select p.id, p.nickname, p.avatar, p.joined_at from public.profiles p where p.id = auth.uid()
  ),
  chats as (
    select m.id, m.nest_id, m.state, m.created_at, m.deleted_at,
           (n.closed_at is not null or n.closes_at <= now()) as closed,
           case when m.deleted_at is not null or m.state = 'hidden'
                     or n.closed_at is not null or n.closes_at <= now() then null
                else m.shown_body end as body,
           n.title
      from public.chat_messages m
      join me on m.user_id = me.id
      join public.nests n on n.id = m.nest_id
     where m.state <> 'blocked'
  ),
  recent_chats as (
    select c.* from chats c order by c.id desc limit 30
  ),
  recent_votes as (
    select v.nest_id, n.title, s.name as stock_name, v.direction, v.created_at
      from public.votes v
      join me on v.user_id = me.id
      join public.nests n on n.id = v.nest_id
      join public.stocks s on s.id = v.stock_id
     order by v.created_at desc limit 30
  ),
  feeds as (
    select count(*) as total
      from public.chat_feeds f
      join public.chat_messages m on m.id = f.message_id
      join me on m.user_id = me.id
  )
  select case when not exists (select 1 from me) then
    jsonb_build_object('joined', false, 'nickname', null, 'avatar', null)
  else (
    select jsonb_build_object(
      'joined', me.joined_at is not null,
      'nickname', me.nickname,
      'avatar', me.avatar,
      'chat_count', (select count(*) from chats where deleted_at is null),
      'feeds_received', (select total from feeds),
      'feed_badge', coalesce((select b.badge from public.moi_badges b where b.user_id = me.id), false),
      'chats', coalesce((select jsonb_agg(jsonb_build_object(
                  'nest_id', rc.nest_id, 'title', rc.title, 'body', rc.body, 'state', rc.state,
                  'deleted', rc.deleted_at is not null, 'closed', rc.closed, 'at', rc.created_at)
                  order by rc.id desc)
                from recent_chats rc), '[]'::jsonb),
      'votes', coalesce((select jsonb_agg(jsonb_build_object(
                  'nest_id', rv.nest_id, 'title', rv.title, 'stock', rv.stock_name,
                  'direction', rv.direction, 'at', rv.created_at) order by rv.created_at desc)
                from recent_votes rv), '[]'::jsonb)
    ) from me
  ) end;
$$;

-- ── 8 주간 인기 프로필 ───────────────────────────────────────────────
-- 최근 7일 모이가 많은 순. 닉네임 · 고른 그림 · 모이 수 · 배지만 돌려줘요(누가 줬는지 · 활동 내용은 없음).
create function public.weekly_popular_profiles(p_limit integer default 10)
returns table (rank integer, nickname text, avatar text, moi integer, badge boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select (row_number() over (order by b.moi_week desc, b.moi_window desc, p.nickname))::integer,
         p.nickname, p.avatar, b.moi_week, b.badge
    from public.moi_badges b
    join public.profiles p on p.id = b.user_id
   where b.moi_week > 0 and p.nickname is not null
   order by b.moi_week desc, b.moi_window desc, p.nickname
   limit least(greatest(coalesce(p_limit, 10), 1), 30);
$$;
revoke execute on function public.weekly_popular_profiles(integer) from public;
grant execute on function public.weekly_popular_profiles(integer) to anon, authenticated;

-- ── 9 5분마다 다시 세기 · 처음 한 번 ────────────────────────────────────
select cron.schedule('kiwoot-moi-badges', '*/5 * * * *', 'select public.refresh_moi_badges()');
select public.refresh_moi_badges();

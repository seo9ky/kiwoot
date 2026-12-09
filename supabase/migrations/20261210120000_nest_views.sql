-- 38. 둥지 게시물 조회수(12/10 석이 요청, 영웅문S# '키움증권알리미' 게시물의 '조회수 N' 모양)
--
-- 한 사람이 한 둥지에 조회수를 1만 올려요(석이가 정함). 수는 지어 넣지 않고 줄을 넣어 SQL이 세요(루트 CLAUDE.md 3절 8번).
--
-- 만드는 것
--   1 nest_views: 둥지 · 이용자마다 한 줄(처음 본 시각). 화면은 직접 읽거나 쓰지 않고 아래 함수로만 다뤄요.
--   2 record_nest_view(둥지): 로그인한 사람이 둥지를 열면 한 줄 남기고(이미 있으면 그대로) 그 둥지의 조회수를 돌려줘요.
--     화면은 이 브라우저에 로그인(익명 계정)이 이미 있을 때만 불러요. 보기만으로 익명 계정을 만들지 않아요(08 하트와 같은 규칙).
--   3 nest_view_count(둥지): 조회수만 읽어요(로그인이 없을 때).
--   4 nest_views_from_activity(둥지들, service_role): 그 둥지에 투표 · 채팅 · 모이 · 하트 · 스크랩을 남긴 사람,
--     채팅방에 들어와 있던 가상 이용자를 '본 사람'으로 남겨요(활동했으면 본 것이라서). 가상 이용자 채우기(crowd-backfill)가
--     닫힌 둥지를 채운 뒤 부르고, 이 파일도 적용할 때 모든 둥지에 한 번 불러요.
--   5 crowd_seen(): 37번과 같고, 들어와 있는 가상 이용자를 nest_views에도 남겨요(create or replace, 모양 같음).
--
-- 지우는 SQL: crowd_seen()의 10분 넘은 crowd_presence 줄 지우기(37번과 같음)만 있어요. drop · truncate · 조건 없는 delete는 없어요.

-- ── 1 조회 ────────────────────────────────────────────────────────

create table public.nest_views (
  nest_id   bigint      not null references public.nests (id) on delete cascade,
  user_id   uuid        not null references auth.users (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (nest_id, user_id)
);
alter table public.nest_views enable row level security;
comment on table public.nest_views is
  '둥지 게시물을 본 사람(둥지 · 이용자마다 한 줄, 12/10 석이). 화면은 record_nest_view() · nest_view_count()로만 다뤄요';
-- 정책 · GRANT를 두지 않아요(함수로만).

-- ── 2 보기 남기기 ──────────────────────────────────────────────────
-- 돌려주는 값: 그 둥지의 조회수. 로그인이 없거나 둥지가 없으면 null.
create function public.record_nest_view(p_nest_id bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return null;
  end if;
  if not exists (select 1 from public.nests n where n.id = p_nest_id) then
    return null;
  end if;
  insert into public.nest_views (nest_id, user_id)
  values (p_nest_id, v_uid)
  on conflict (nest_id, user_id) do nothing;
  return (select count(*) from public.nest_views v where v.nest_id = p_nest_id);
end;
$$;
revoke execute on function public.record_nest_view(bigint) from public, anon;
grant execute on function public.record_nest_view(bigint) to authenticated;

-- ── 3 조회수 읽기 ──────────────────────────────────────────────────
create function public.nest_view_count(p_nest_id bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from public.nest_views v where v.nest_id = p_nest_id;
$$;
revoke execute on function public.nest_view_count(bigint) from public;
grant execute on function public.nest_view_count(bigint) to anon, authenticated;

-- ── 4 활동한 사람을 본 사람으로 ─────────────────────────────────────
-- 본 시각은 그 사람이 그 둥지에서 처음 활동한 시각이에요. 이미 있는 줄은 그대로 둬요. 돌려주는 값: 새로 넣은 줄 수.
create function public.nest_views_from_activity(p_nest_ids bigint[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_done integer;
begin
  insert into public.nest_views (nest_id, user_id, viewed_at)
  select a.nest_id, a.user_id, min(a.at)
    from (
      select v.nest_id, v.user_id, v.created_at as at from public.votes v where v.nest_id = any (p_nest_ids)
      union all
      select c.nest_id, c.user_id, c.created_at from public.chat_messages c where c.nest_id = any (p_nest_ids)
      union all
      select f.nest_id, f.user_id, f.created_at from public.chat_feeds f where f.nest_id = any (p_nest_ids)
      union all
      select l.nest_id, l.user_id, l.created_at from public.nest_likes l where l.nest_id = any (p_nest_ids)
      union all
      select s.nest_id, s.user_id, s.created_at from public.nest_scraps s where s.nest_id = any (p_nest_ids)
      union all
      select p.nest_id, p.user_id, p.seen_at from public.crowd_presence p where p.nest_id = any (p_nest_ids)
    ) a
   where exists (select 1 from auth.users u where u.id = a.user_id)
   group by a.nest_id, a.user_id
  on conflict (nest_id, user_id) do nothing;
  get diagnostics v_done = row_count;
  return v_done;
end;
$$;
revoke execute on function public.nest_views_from_activity(bigint[]) from public, anon, authenticated;
grant execute on function public.nest_views_from_activity(bigint[]) to service_role;

-- ── 5 들어와 있는 가상 이용자도 본 사람으로 ─────────────────────────
create or replace function public.crowd_seen(p_nest_id bigint, p_user_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_done integer;
begin
  if coalesce(array_length(p_user_ids, 1), 0) > 500 then
    return 0;
  end if;
  if not exists (select 1 from public.nests n
                  where n.id = p_nest_id and n.closed_at is null and n.closes_at > now()) then
    return 0;
  end if;
  insert into public.crowd_presence (nest_id, user_id, seen_at)
  select p_nest_id, c.user_id, now()
    from public.crowd_users c
   where c.user_id = any (coalesce(p_user_ids, '{}'::uuid[]))
  on conflict (nest_id, user_id) do update set seen_at = excluded.seen_at;
  get diagnostics v_done = row_count;
  -- 38번: 들어와 있는 가상 이용자는 이 둥지를 본 사람이에요(한 사람 1번).
  insert into public.nest_views (nest_id, user_id)
  select p_nest_id, c.user_id
    from public.crowd_users c
   where c.user_id = any (coalesce(p_user_ids, '{}'::uuid[]))
  on conflict (nest_id, user_id) do nothing;
  -- 오래된 줄은 그 둥지에서만 치워요(세는 데는 2분 안만 써요).
  delete from public.crowd_presence
   where nest_id = p_nest_id and seen_at < now() - interval '10 minutes';
  return v_done;
end;
$$;
revoke execute on function public.crowd_seen(bigint, uuid[]) from public, anon, authenticated;
grant execute on function public.crowd_seen(bigint, uuid[]) to service_role;

-- ── 적용할 때 한 번: 지금까지 활동한 사람을 본 사람으로 ──────────────
select public.nest_views_from_activity(array(select id from public.nests));

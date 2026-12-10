-- 37. 열린 둥지의 가상 이용자 활동을 실시간 커뮤니티처럼(12/10 석이 요청, '시연 커뮤니티 채우기 기획서' 4절)
--
-- 12/10 석이 요청: 열린 둥지마다 가상 참여자 50~200명, 실시간으로 고친 채팅 · 지운 채팅, 모든 둥지의 하트가 오르내림.
-- 활동 엔진(nest/lib/crowd/run.ts)만 부르고, 가상 이용자(crowd_users)의 줄만 만들고 지워요. 실제 이용자의 줄은 건드리지 않아요.
-- 수는 지어 넣지 않고 줄을 넣어 SQL이 세요(루트 CLAUDE.md 3절 8번).
--
-- 만드는 것
--   1 crowd_presence: 가상 이용자가 그 둥지 채팅방에 '들어와 있음'을 남기는 표(둥지 · 이용자마다 한 줄, 마지막으로 본 시각).
--     실제 이용자의 '들어와 있음'은 지금처럼 Realtime Presence예요. 가상 이용자는 채널에 들어오지 않아 이 표로 남겨요.
--     crowd_seen(): 엔진이 바퀴마다 그 분에 들어와 있는 가상 이용자의 시각을 새로 써요(열린 둥지만).
--   2 crowd_delete_chat(): 가상 이용자가 자기 채팅을 지워요. delete_chat()과 같은 규칙(글은 남기고 지운 표시, 'delete' 알림).
--     고치기는 edit_chat()을 그대로 써요(서버가 이용자를 정해 부르는 함수라서).
--   3 crowd_unlike(): 그 둥지에서 가상 이용자의 하트를 n개까지 무작위로 거둬요(하트가 오르내리게).
--   4 nest_live_stats(): 'crowd_recent'에 최근 2분 안에 들어와 있던 가상 이용자를 더해요(돌려주는 모양은 같아요).
--
-- 지우는 SQL: crowd_unlike()가 가상 이용자의 하트 줄만 조건을 걸어 지워요(n개까지). 시간이 지난 crowd_presence 줄은 crowd_seen()이
-- 그 둥지의 10분 넘은 줄만 지워요. drop · truncate · 조건 없는 delete는 없어요. nest_live_stats()는 create or replace예요.
-- 숫자(2분, 10분, 한 번에 500명 · 20개)는 가안이에요.

-- ── 1 들어와 있음 ──────────────────────────────────────────────────

create table public.crowd_presence (
  nest_id bigint      not null references public.nests (id) on delete cascade,
  user_id uuid        not null references public.crowd_users (user_id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (nest_id, user_id)
);
create index crowd_presence_seen_idx on public.crowd_presence (nest_id, seen_at desc);
alter table public.crowd_presence enable row level security;
comment on table public.crowd_presence is
  '가상 이용자가 둥지 채팅방에 들어와 있음(12/10 석이, 시연 커뮤니티 채우기 4절). 엔진만 crowd_seen()으로 써요. 화면은 nest_live_stats()로 수만 읽어요';
-- 정책 · GRANT를 두지 않아요(함수로만).

-- 그 분에 들어와 있는 가상 이용자: 시각을 지금으로 써요. 열린 둥지가 아니면 아무것도 하지 않아요.
-- 돌려주는 값: 쓴 줄 수. 가상 이용자가 아닌 id는 건너뛰어요.
create function public.crowd_seen(p_nest_id bigint, p_user_ids uuid[])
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
  -- 오래된 줄은 그 둥지에서만 치워요(세는 데는 2분 안만 써요).
  delete from public.crowd_presence
   where nest_id = p_nest_id and seen_at < now() - interval '10 minutes';
  return v_done;
end;
$$;
revoke execute on function public.crowd_seen(bigint, uuid[]) from public, anon, authenticated;
grant execute on function public.crowd_seen(bigint, uuid[]) to service_role;

-- ── 2 가상 이용자의 채팅 지우기 ──────────────────────────────────────
-- delete_chat()과 같아요. 다만 로그인 대신 엔진이 이용자를 정하고, 가상 이용자의 글만 지워요.
-- 돌려주는 값: {ok:true[, already]} 또는 {ok:false, code}  code: not_crowd · no_message · not_owner · closed · not_deletable
create function public.crowd_delete_chat(p_message_id bigint, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg  public.chat_messages%rowtype;
  v_nest public.nests%rowtype;
begin
  if not exists (select 1 from public.crowd_users c where c.user_id = p_user_id) then
    return jsonb_build_object('ok', false, 'code', 'not_crowd');
  end if;
  select * into v_msg from public.chat_messages where id = p_message_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_message');
  end if;
  if v_msg.user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'code', 'not_owner');
  end if;
  if v_msg.deleted_at is not null then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select * into v_nest from public.nests where id = v_msg.nest_id;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if v_msg.state not in ('shown', 'partly_masked') then
    return jsonb_build_object('ok', false, 'code', 'not_deletable');
  end if;

  update public.chat_messages
     set deleted_at = now(), shown_body = null
   where id = v_msg.id;

  begin
    perform realtime.send(jsonb_build_object('id', v_msg.id), 'delete', 'nest:' || v_msg.nest_id, true);
  exception when others then
    null; -- 알림이 실패해도 지운 것은 남아요(다른 화면은 다시 읽을 때 바뀌어요)
  end;
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;
revoke execute on function public.crowd_delete_chat(bigint, uuid) from public, anon, authenticated;
grant execute on function public.crowd_delete_chat(bigint, uuid) to service_role;

-- ── 3 가상 이용자의 하트 거두기 ──────────────────────────────────────
-- 그 둥지에서 가상 이용자의 하트를 n개까지(1~20) 무작위로 지워요. 열린 둥지 · 닫힌 둥지 모두요.
-- 돌려주는 값: 지운 줄 수
create function public.crowd_unlike(p_nest_id bigint, p_count integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_done integer;
begin
  delete from public.nest_likes l
   where l.nest_id = p_nest_id
     and (l.nest_id, l.user_id) in (
       select x.nest_id, x.user_id
         from public.nest_likes x
         join public.crowd_users c on c.user_id = x.user_id
        where x.nest_id = p_nest_id
        order by random()
        limit least(greatest(coalesce(p_count, 1), 1), 20));
  get diagnostics v_done = row_count;
  return v_done;
end;
$$;
revoke execute on function public.crowd_unlike(bigint, integer) from public, anon, authenticated;
grant execute on function public.crowd_unlike(bigint, integer) to service_role;

-- ── 4 둥지 하나의 수: 들어와 있는 가상 이용자 더하기 ─────────────────────
-- 36번과 같고 'crowd_recent'만 바뀌어요: 최근 5분 안에 활동한 가상 이용자 + 최근 2분 안에 들어와 있던 가상 이용자(겹치면 한 번).
create or replace function public.nest_live_stats(p_nest_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when n.id is null then null else jsonb_build_object(
    'nest_id', n.id,
    'closed', (n.closed_at is not null or n.closes_at <= now()),
    'likes', (select count(*) from public.nest_likes l where l.nest_id = n.id),
    'liked', coalesce(auth.uid() is not null and exists (
               select 1 from public.nest_likes l where l.nest_id = n.id and l.user_id = auth.uid()), false),
    'scraps', (select count(*) from public.nest_scraps s where s.nest_id = n.id),
    'scrapped', coalesce(auth.uid() is not null and exists (
               select 1 from public.nest_scraps s where s.nest_id = n.id and s.user_id = auth.uid()), false),
    'chats', (select count(*) from public.chat_messages m where m.nest_id = n.id and m.state <> 'blocked'),
    'feeds', (select count(*) from public.chat_feeds f where f.nest_id = n.id),
    'crowd_recent', (
      select count(*) from (
        select m.user_id from public.chat_messages m
         where m.nest_id = n.id and m.state <> 'blocked' and m.created_at > now() - interval '5 minutes'
        union
        select v.user_id from public.votes v
         where v.nest_id = n.id and v.created_at > now() - interval '5 minutes'
        union
        select f.user_id from public.chat_feeds f
         where f.nest_id = n.id and f.created_at > now() - interval '5 minutes'
        union
        select l.user_id from public.nest_likes l
         where l.nest_id = n.id and l.created_at > now() - interval '5 minutes'
        union
        select s.user_id from public.nest_scraps s
         where s.nest_id = n.id and s.created_at > now() - interval '5 minutes'
        union
        select p.user_id from public.crowd_presence p
         where p.nest_id = n.id and p.seen_at > now() - interval '2 minutes'
      ) a
      where exists (select 1 from public.crowd_users c where c.user_id = a.user_id)),
    'tally', coalesce((
      select jsonb_agg(jsonb_build_object('stock_id', t.stock_id, 'mine', t.mine,
                                          'up', t.up, 'down', t.down, 'held', t.held)
                       order by t.stock_id)
        from public.vote_tally(n.id) t
       where t.mine is not null or t.up + t.down + t.held > 0), '[]'::jsonb)
  ) end
    from (select 1) one
    left join public.nests n on n.id = p_nest_id;
$$;
revoke execute on function public.nest_live_stats(bigint) from public;
grant execute on function public.nest_live_stats(bigint) to anon, authenticated, service_role;

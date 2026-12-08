-- 31. 닫힌 둥지의 채팅은 이용자에게 모두 비공개(12/8 석이가 정함, docs/decisions.md).
-- 닫힌 둥지에서는 누구도(글쓴이 본인도) 채팅 글을 읽지 못하고, 리포트 · 신호 · 공시 · 투표 결과만 봐요.
-- 화면이 채팅을 읽는 함수 다섯 개가 닫힌 둥지에는 글을 돌려주지 않게 해요. 모양(돌려주는 칸)은 그대로예요.
--   chat_page · recent_chat: 닫힌 둥지면 빈 목록
--   chat_line_info: 닫힌 둥지면 빈 목록(모이 수 · 배지 · 내 글)
--   stock_room_brief: 종가 · 등락률은 그대로, 닫힌 둥지면 말한 사람 수 0 · 최근 채팅 없음
--   my_profile_home: 닫힌 둥지의 내 채팅은 글을 비우고 'closed': true(수는 그대로 셈)
-- 닫힘의 기준은 post_chat() · cast_vote()와 같아요: closed_at이 있거나 closes_at이 지났음.
-- 채팅 줄 자체는 지우지 않아요. 회사 안 보관(운영자 화면 · 둥지 지킴이 검토)은 그대로이고, 보관 기간은 가안(준법 검토 필요).
-- 운영자가 둥지를 다시 열면(reopen_nest) 그 둥지의 채팅은 다시 보여요.
-- 지우는 SQL(drop · truncate · delete) 없음. create or replace만 있어요.

create or replace function public.chat_page(p_nest_id bigint, p_before_id bigint default null, p_limit integer default 50)
returns table (id bigint, nickname text, shown_body text, state text, created_at timestamptz,
               edited_at timestamptz, deleted boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id,
         case when m.state = 'hidden' then null else p.nickname end,
         case when m.deleted_at is not null then null else m.shown_body end,
         m.state,
         m.created_at,
         m.edited_at,
         m.deleted_at is not null
    from public.chat_messages m
    join public.profiles p on p.id = m.user_id
    join public.nests n on n.id = m.nest_id
   where m.nest_id = p_nest_id
     and n.closed_at is null and n.closes_at > now()
     and m.state <> 'blocked'
     and (p_before_id is null or m.id < p_before_id)
   order by m.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create or replace function public.recent_chat(p_nest_id bigint, p_before_id bigint default null, p_limit integer default 50)
returns table (id bigint, nickname text, shown_body text, state text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id,
         case when m.state = 'hidden' then null else p.nickname end,
         case when m.deleted_at is not null then '삭제된 채팅입니다' else m.shown_body end,
         m.state,
         m.created_at
    from public.chat_messages m
    join public.profiles p on p.id = m.user_id
    join public.nests n on n.id = m.nest_id
   where m.nest_id = p_nest_id
     and n.closed_at is null and n.closes_at > now()
     and m.state <> 'blocked'
     and (p_before_id is null or m.id < p_before_id)
   order by m.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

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
  ),
  authors as (
    select a.user_id,
           (select count(*)
              from public.chat_feeds f
              join public.chat_messages m2 on m2.id = f.message_id
             where m2.user_id = a.user_id and f.created_at > now() - interval '30 days') as received
      from (select distinct user_id from msgs) a
  )
  select m.id,
         (select count(*) from public.chat_feeds f where f.message_id = m.id)::integer,
         coalesce(au.received >= 10, false),
         coalesce(m.user_id = auth.uid(), false)
    from msgs m
    left join authors au on au.user_id = m.user_id;
$$;

create or replace function public.stock_room_brief(p_nest_id bigint, p_stock_id text)
returns table (
  trade_date     date,
  close          numeric,
  change_pct     numeric,
  people         bigint,
  last_id        bigint,
  last_nickname  text,
  last_body      text,
  last_at        timestamptz,
  last_edited_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select lower(name) as name from public.stocks where id = p_stock_id
  ),
  px as (
    select d.trade_date, d.close,
           lag(d.close) over (order by d.trade_date) as prev
      from (select trade_date, close from public.prices_daily
             where stock_id = p_stock_id
             order by trade_date desc limit 2) d
  ),
  last_px as (
    select trade_date, close,
           case when prev is null or prev = 0 then null
                else round((close - prev) / prev * 100, 2) end as change_pct
      from px order by trade_date desc limit 1
  ),
  talk as (
    select m.id, m.user_id, m.shown_body, m.created_at, m.edited_at, m.state
      from public.chat_messages m
      join public.nests n on n.id = m.nest_id, s
     where m.nest_id = p_nest_id
       and n.closed_at is null and n.closes_at > now()
       and m.state in ('shown', 'partly_masked')
       and m.deleted_at is null
       and m.shown_body is not null
       and length(s.name) > 0
       and position(s.name in lower(m.shown_body)) > 0
  ),
  last_talk as (
    select t.id, p.nickname, t.shown_body, t.created_at, t.edited_at
      from talk t join public.profiles p on p.id = t.user_id
     order by t.id desc limit 1
  )
  select lp.trade_date, lp.close, lp.change_pct,
         (select count(distinct user_id) from talk),
         lt.id, lt.nickname, lt.shown_body, lt.created_at, lt.edited_at
    from (select 1) one
    left join last_px lp on true
    left join last_talk lt on true;
$$;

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
  -- 내 채팅: 전송 차단 글은 빼요(남에게 보인 적 없는 글). 지운 글은 수에서 빼고 목록에는 흔적만.
  -- 닫힌 둥지의 글은 본인에게도 보여 주지 않아요(31번). 수에는 그대로 셈.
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
  -- 내 채팅이 받은 모이(모두 / 최근 30일). 30일 10개 이상이면 모이 배지(chat_line_info()와 같은 기준, 가안).
  feeds as (
    select count(*) as total,
           count(*) filter (where f.created_at > now() - interval '30 days') as recent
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
      'feed_badge', (select recent >= 10 from feeds),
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

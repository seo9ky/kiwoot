-- 28. 가입 7 프로필 홈(12/7 석이 요청): 04 머리 줄의 사람 아이콘에서 들어와요.
-- 로그인한 본인 것만 돌려줘요. 숫자는 모두 이 함수가 DB에서 센 값이에요.
-- 지우는 SQL 없음(drop · truncate · delete 없음).

create function public.my_profile_home()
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
  chats as (
    select m.id, m.nest_id, m.state, m.created_at, m.deleted_at,
           case when m.deleted_at is not null or m.state = 'hidden' then null else m.shown_body end as body
      from public.chat_messages m join me on m.user_id = me.id
     where m.state <> 'blocked'
  ),
  recent_chats as (
    select c.*, n.title from chats c join public.nests n on n.id = c.nest_id
     order by c.id desc limit 30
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
                  'deleted', rc.deleted_at is not null, 'at', rc.created_at) order by rc.id desc)
                from recent_chats rc), '[]'::jsonb),
      'votes', coalesce((select jsonb_agg(jsonb_build_object(
                  'nest_id', rv.nest_id, 'title', rv.title, 'stock', rv.stock_name,
                  'direction', rv.direction, 'at', rv.created_at) order by rv.created_at desc)
                from recent_votes rv), '[]'::jsonb)
    ) from me
  ) end;
$$;
revoke execute on function public.my_profile_home() from public, anon;
grant execute on function public.my_profile_home() to authenticated;

-- 모이 취소(12/7 석이 요청, 규칙은 가안).
-- 모이를 준 사람이 그 채팅을 다시 길게 눌러 '모이 취소'를 해요. 취소한 뒤 다시 줄 수 있어요.
-- 지우는 SQL: take_back_feed()가 본인이 준 모이 한 줄만 지워요(조건 있는 delete). drop · truncate 없음.
--
-- 1) chat_feed_cancels: 취소 기록. 주기 · 취소를 되풀이해 알림을 쏟아 내지 못하게 1분에 10번까지만 받아요.
--    화면은 직접 읽거나 쓰지 않아요(RLS 켜고 정책 · GRANT 없음).
-- 2) take_back_feed(p_message_id): 모이 취소. 열린 둥지에서만. 취소하면 그 글의 모이 수를 채널 'nest:<id>'의 'feed'로 알려요.
-- 3) chat_my_feeds(p_nest_id, p_message_ids): 이 가운데 내가 모이를 준 글 id. 메뉴를 '모이 주기' · '모이 취소'로 가르는 데만 써요.
--    누가 줬는지는 본인 것만 돌려줘요.

create table public.chat_feed_cancels (
  id          bigint generated always as identity primary key,
  message_id  bigint      not null references public.chat_messages (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index chat_feed_cancels_user_created_idx on public.chat_feed_cancels (user_id, created_at desc);
create index chat_feed_cancels_message_idx on public.chat_feed_cancels (message_id);
alter table public.chat_feed_cancels enable row level security;
comment on table public.chat_feed_cancels is '모이 취소 기록. 화면은 직접 읽거나 쓰지 않고 take_back_feed()로만 다뤄요';

create function public.take_back_feed(p_message_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_msg    public.chat_messages%rowtype;
  v_nest   public.nests%rowtype;
  v_recent integer;
  v_feeds  integer;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  select * into v_msg from public.chat_messages where id = p_message_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_message');
  end if;
  select * into v_nest from public.nests where id = v_msg.nest_id;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if not exists (select 1 from public.chat_feeds where message_id = p_message_id and user_id = v_user) then
    select count(*) into v_feeds from public.chat_feeds where message_id = p_message_id;
    return jsonb_build_object('ok', true, 'already', true, 'feeds', v_feeds);
  end if;
  select count(*) into v_recent from public.chat_feed_cancels
   where user_id = v_user and created_at > now() - interval '1 minute';
  if v_recent >= 10 then
    return jsonb_build_object('ok', false, 'code', 'too_many');
  end if;

  delete from public.chat_feeds where message_id = p_message_id and user_id = v_user;
  insert into public.chat_feed_cancels (message_id, user_id) values (p_message_id, v_user);

  select count(*) into v_feeds from public.chat_feeds where message_id = p_message_id;
  begin
    perform realtime.send(jsonb_build_object('id', p_message_id, 'feeds', v_feeds),
                          'feed', 'nest:' || v_msg.nest_id, true);
  exception when others then
    null; -- 알림이 실패해도 취소는 남아요
  end;
  return jsonb_build_object('ok', true, 'already', false, 'feeds', v_feeds);
end;
$$;
revoke execute on function public.take_back_feed(bigint) from public;
grant execute on function public.take_back_feed(bigint) to authenticated;

create function public.chat_my_feeds(p_nest_id bigint, p_message_ids bigint[])
returns table (message_id bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select f.message_id
    from public.chat_feeds f
   where f.nest_id = p_nest_id
     and f.user_id = auth.uid()
     and f.message_id = any (p_message_ids[1:200]);
$$;
revoke execute on function public.chat_my_feeds(bigint, bigint[]) from public;
grant execute on function public.chat_my_feeds(bigint, bigint[]) to authenticated;

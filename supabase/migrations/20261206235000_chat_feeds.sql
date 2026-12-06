-- 모이 주기 (노션 개발 페이지 15절 '여유'의 chat_feeds, 피그마 06 '채팅 누름 메뉴'. 규칙은 가안)
-- 이용자가 남의 채팅을 길게 눌러 '모이 주기'를 해요.
-- 규칙(가안 · 석이 확정 전):
--   한 글에 한 사람 1번, 취소 없음 / 내 채팅 · 가린 채팅에는 못 줌 / 열린 둥지에서만 / 1분에 30번까지
-- 모이 수는 둥지 단위로만 보여요(채팅 시트 머리, 08 · 14 카드). 누가 줬는지는 화면에 나가지 않아요.
-- 모이는 신호(종목별 건수) 계산에 쓰지 않아요.
-- 지우는 SQL 없어요.

create table public.chat_feeds (
  message_id  bigint      not null references public.chat_messages (id) on delete cascade,
  nest_id     bigint      not null references public.nests (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index chat_feeds_nest_idx on public.chat_feeds (nest_id);
create index chat_feeds_user_created_idx on public.chat_feeds (user_id, created_at desc);
alter table public.chat_feeds enable row level security;
comment on table public.chat_feeds is '모이. 화면은 직접 읽거나 쓰지 않고 give_feed() · nest_activity()로만 다뤄요';
-- 정책 · GRANT를 두지 않아요: 화면은 아래 함수만 불러요.

-- 모이 주기(로그인한 이용자)
create function public.give_feed(p_message_id bigint)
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
  if v_msg.user_id = v_user then
    return jsonb_build_object('ok', false, 'code', 'own_message');
  end if;
  if v_msg.state in ('hidden', 'blocked') then
    return jsonb_build_object('ok', false, 'code', 'hidden');
  end if;
  if exists (select 1 from public.chat_feeds where message_id = p_message_id and user_id = v_user) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select count(*) into v_recent from public.chat_feeds
   where user_id = v_user and created_at > now() - interval '1 minute';
  if v_recent >= 30 then
    return jsonb_build_object('ok', false, 'code', 'too_many');
  end if;

  insert into public.chat_feeds (message_id, nest_id, user_id)
  values (p_message_id, v_msg.nest_id, v_user)
  on conflict (message_id, user_id) do nothing;
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;
revoke execute on function public.give_feed(bigint) from public, anon;
grant execute on function public.give_feed(bigint) to authenticated;

-- 둥지마다 모이 수와 채팅 수(전송 차단 글은 빼요). 피그마의 '모이 · 채팅 수'
create function public.nest_activity(p_nest_ids bigint[])
returns table (nest_id bigint, feeds bigint, chats bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id,
         (select count(*) from public.chat_feeds f where f.nest_id = n.id),
         (select count(*) from public.chat_messages m where m.nest_id = n.id and m.state <> 'blocked')
    from public.nests n
   where n.id = any (p_nest_ids);
$$;
revoke execute on function public.nest_activity(bigint[]) from public;
grant execute on function public.nest_activity(bigint[]) to anon, authenticated, service_role;

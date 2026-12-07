-- 22. 키무새 게시물 공감(하트) (12/7 석이 요청)
-- 게시물 공감은 하트, 채팅 공감은 모이예요. 하트는 둥지(키무새 게시물)마다 한 사람 1번이고, 다시 누르면 취소돼요.
-- 열린 둥지에서만 누를 수 있고, 닫힌 둥지는 수만 보여요. 누가 눌렀는지는 화면에 나가지 않아요.
-- 하트는 신호(종목별 건수) 계산에도, 투표 결과에도 쓰지 않아요.
-- 지우는 SQL 없음(취소는 이용자 본인의 하트 한 줄만 지워요).

create table public.nest_likes (
  nest_id     bigint      not null references public.nests (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (nest_id, user_id)
);
create index nest_likes_user_created_idx on public.nest_likes (user_id, created_at desc);
alter table public.nest_likes enable row level security;
comment on table public.nest_likes is '키무새 게시물 하트. 화면은 직접 읽거나 쓰지 않고 set_nest_like() · nest_like_info()로만 다뤄요';
-- 정책 · GRANT를 두지 않아요: 화면은 아래 함수만 불러요.

-- 하트 누르기 · 취소(로그인한 이용자, 열린 둥지만, 1분에 30번까지)
create function public.set_nest_like(p_nest_id bigint, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_nest   public.nests%rowtype;
  v_recent integer;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  select * into v_nest from public.nests where id = p_nest_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  select count(*) into v_recent from public.nest_likes
   where user_id = v_user and created_at > now() - interval '1 minute';
  if p_on and v_recent >= 30 then
    return jsonb_build_object('ok', false, 'code', 'too_many');
  end if;

  if p_on then
    insert into public.nest_likes (nest_id, user_id)
    values (p_nest_id, v_user)
    on conflict (nest_id, user_id) do nothing;
  else
    delete from public.nest_likes where nest_id = p_nest_id and user_id = v_user;
  end if;

  return jsonb_build_object(
    'ok', true,
    'liked', p_on,
    'likes', (select count(*) from public.nest_likes where nest_id = p_nest_id)
  );
end;
$$;
revoke execute on function public.set_nest_like(bigint, boolean) from public, anon;
grant execute on function public.set_nest_like(bigint, boolean) to authenticated;

-- 둥지의 하트 수와 내가 눌렀는지(로그인 전이면 mine = false)
create function public.nest_like_info(p_nest_id bigint)
returns table (likes bigint, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.nest_likes where nest_id = p_nest_id),
         coalesce(auth.uid() is not null and exists (
           select 1 from public.nest_likes where nest_id = p_nest_id and user_id = auth.uid()
         ), false);
$$;
revoke execute on function public.nest_like_info(bigint) from public;
grant execute on function public.nest_like_info(bigint) to anon, authenticated, service_role;

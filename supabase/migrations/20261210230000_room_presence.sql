-- 48 · 종목방 '지금 참여중' 사람 수(12/10 저녁 석이 요청: 실시간 인기 채팅방 · 종목방의 참여자 수가 실시간으로 바뀌게)
--
-- 전에는 stock_room_info()의 people이 그 방에 글을 쓴 사람 수(지금까지 전부)라 거의 늘기만 했어요.
-- 이제 그 방에 '지금 들어와 있는' 사람 수예요: 최근 2분 안에 그 방에 들어와 있던 사람(stock_room_presence)을 SQL이 세요.
-- 수를 정해 넣지 않아요(루트 CLAUDE.md 3절 8번). 들어와 있음은 줄로 남기고 SQL이 세요(둥지의 crowd_presence와 같은 방식, DB 변경 37번).
--
-- 만드는 것
--   1 stock_room_presence: 종목방 · 이용자마다 한 줄(마지막으로 들어와 있던 시각). RLS 켜고 정책 없음(함수로만).
--   2 crowd_room_seen(종목 id, 가상 이용자들, service_role만): 가상 이용자가 그 방에 들어와 있다고 남겨요.
--     웹 서버가 화면이 읽는 방에 대해 1분에 한 번 불러요(nest/app/api/rooms/presence). 가상 이용자(crowd_users)만 받아요.
--     그 방의 10분 넘은 줄은 지워요(조건 있는 delete, 37번 crowd_seen()과 같음).
--   3 stock_room_info()(create or replace, 모양 같음): people = 최근 2분 안에 들어와 있던 사람 수.
--     그 방에 들어와 있음 기록이 아직 없으면(아무도 보지 않은 방) 예전처럼 글을 쓴 사람 수예요.
--     stock_room_brief()는 이 함수를 읽어서 같이 바뀌어요.
--
-- 지우는 SQL: crowd_room_seen()의 그 방 10분 넘은 줄 지우기(조건 있는 delete)만 있어요. drop · truncate · 조건 없는 delete 없음.

-- ── 1 들어와 있음 ──────────────────────────────────────────────────
create table public.stock_room_presence (
  stock_id text        not null references public.stocks (id) on delete cascade,
  user_id  uuid        not null references auth.users (id) on delete cascade,
  seen_at  timestamptz not null default now(),
  primary key (stock_id, user_id)
);
create index stock_room_presence_seen_idx on public.stock_room_presence (stock_id, seen_at);
alter table public.stock_room_presence enable row level security;
comment on table public.stock_room_presence is
  '종목방에 들어와 있는 사람(방 · 이용자마다 한 줄, 12/10 석이). 화면은 stock_room_info() · stock_room_brief()로만 읽어요';
-- 정책 · GRANT를 두지 않아요(함수로만).

-- ── 2 가상 이용자 들어와 있음 남기기(서버 비밀 키만) ────────────────────
create function public.crowd_room_seen(p_stock_id text, p_user_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if p_stock_id is null or not exists (select 1 from public.stocks where id = p_stock_id) then
    return 0;
  end if;
  delete from public.stock_room_presence
   where stock_id = p_stock_id and seen_at < now() - interval '10 minutes';
  insert into public.stock_room_presence (stock_id, user_id, seen_at)
  select p_stock_id, c.user_id, now()
    from public.crowd_users c
   where c.user_id = any ((coalesce(p_user_ids, '{}'::uuid[]))[1:400])
  on conflict (stock_id, user_id) do update set seen_at = excluded.seen_at;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function public.crowd_room_seen(text, uuid[]) from public, anon, authenticated;
grant execute on function public.crowd_room_seen(text, uuid[]) to service_role;

-- ── 3 방 요약: 사람 수를 '지금 들어와 있는 사람'으로 ─────────────────────
create or replace function public.stock_room_info(p_stock_ids text[])
returns table (stock_id text, people bigint, last_id bigint, last_nickname text, last_body text, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id,
         case
           when exists (select 1 from public.stock_room_presence p where p.stock_id = s.id)
             then (select count(*) from public.stock_room_presence p
                    where p.stock_id = s.id and p.seen_at > now() - interval '2 minutes')
           else (select count(distinct l.user_id) from public.stock_room_lines l where l.stock_id = s.id)
         end,
         lt.id, lt.nickname, lt.body, lt.created_at
    from public.stocks s
    left join lateral (
      select l.id, p.nickname, l.body, l.created_at
        from public.stock_room_lines l
        join public.profiles p on p.id = l.user_id
       where l.stock_id = s.id
       order by l.created_at desc, l.id desc
       limit 1
    ) lt on true
   where s.id = any ((coalesce(p_stock_ids, '{}'::text[]))[1:200]);
$$;
revoke execute on function public.stock_room_info(text[]) from public;
grant execute on function public.stock_room_info(text[]) to anon, authenticated, service_role;

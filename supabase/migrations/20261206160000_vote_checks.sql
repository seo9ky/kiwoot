-- 투표 조작 탐지 (노션 8절, 기획서 07. 가안)
-- 투표가 들어올 때 신호 3개를 보고, 2개 이상이면 그 표를 '이상 투표 확인 중'(held)으로 떼어 둬요.
--   1 투표 급증: 같은 종목에 최근 1분 5표 이상이고, 직전 10분의 1분 평균의 3배 이상
--   2 동시 행동: 같은 종목·같은 방향으로 최근 10초에 5표 이상
--   3 새 계정: 계정을 만든 지 2분이 안 됨
--   (동행 계정 찾기는 아직 만들지 않았어요)
-- 떼어 둔 표는 결과에 세지 않아요. 운영자가 '정상'(cleared)으로 넣거나 '빼기'(excluded)로 정해요.
-- 투표 결과는 여전히 신호(nest_signals) 계산에 쓰지 않아요.
--
-- ⚠️ vote_tally()는 돌려주는 칸이 바뀌어서 함수를 지우고(drop function) 다시 만들어요. 데이터는 지우지 않아요.

alter table public.votes
  add column check_state   text   not null default 'ok' check (check_state in ('ok', 'held', 'cleared', 'excluded')),
  add column check_reasons text[] not null default '{}';
create index votes_nest_stock_created_idx on public.votes (nest_id, stock_id, created_at desc);
-- 투표는 cast_vote()로만 넣어요(검사를 건너뛰고 테이블에 바로 넣지 못하게).
revoke insert on table public.votes from authenticated;

create index votes_held_idx on public.votes (check_state) where check_state = 'held';

-- 결과 세기: ok·cleared만 세고, 떼어 둔 표(held)는 따로 세요.
create or replace function public.vote_counts(p_nest_id bigint, p_stock_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'up',   count(*) filter (where direction = 'up'   and check_state in ('ok', 'cleared')),
    'down', count(*) filter (where direction = 'down' and check_state in ('ok', 'cleared')),
    'held', count(*) filter (where check_state = 'held'))
  from public.votes where nest_id = p_nest_id and stock_id = p_stock_id;
$$;

-- 이상 투표 신호 보기(내부용). 방금 넣은 표도 포함해서 세요.
create function public.vote_signals(p_nest_id bigint, p_stock_id text, p_user_id uuid, p_direction text)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_recent  integer;
  v_before  integer;
  v_same    integer;
  v_reasons text[] := '{}';
begin
  select count(*) into v_recent from public.votes
   where nest_id = p_nest_id and stock_id = p_stock_id and created_at > now() - interval '1 minute';
  select count(*) into v_before from public.votes
   where nest_id = p_nest_id and stock_id = p_stock_id
     and created_at > now() - interval '11 minutes' and created_at <= now() - interval '1 minute';
  if v_recent >= 5 and v_recent >= 3 * (v_before / 10.0) then
    v_reasons := array_append(v_reasons, 'burst_3x');
  end if;

  select count(*) into v_same from public.votes
   where nest_id = p_nest_id and stock_id = p_stock_id and direction = p_direction
     and created_at > now() - interval '10 seconds';
  if v_same >= 5 then
    v_reasons := array_append(v_reasons, 'same_time_10s');
  end if;

  if exists (select 1 from auth.users where id = p_user_id and created_at > now() - interval '2 minutes') then
    v_reasons := array_append(v_reasons, 'new_account_2m');
  end if;
  return v_reasons;
end;
$$;
revoke execute on function public.vote_signals(bigint, text, uuid, text) from public, anon, authenticated;

-- 투표하기(신호 보기를 더함). 돌려주는 값에 held(확인 중인 표 수)를 더해요.
create or replace function public.cast_vote(p_nest_id bigint, p_stock_id text, p_direction text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_nest     public.nests%rowtype;
  v_mine     text;
  v_inserted boolean;
  v_reasons  text[];
  v_count    jsonb;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  if p_direction not in ('up', 'down') then
    return jsonb_build_object('ok', false, 'code', 'bad_direction');
  end if;
  select * into v_nest from public.nests where id = p_nest_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if not exists (select 1 from public.nest_signals where nest_id = p_nest_id and stock_id = p_stock_id) then
    return jsonb_build_object('ok', false, 'code', 'no_stock');
  end if;

  perform public.ensure_profile(v_user, p_nickname);

  insert into public.votes (nest_id, stock_id, user_id, direction)
  values (p_nest_id, p_stock_id, v_user, p_direction)
  on conflict (nest_id, stock_id, user_id) do nothing;
  v_inserted := found;

  if v_inserted then
    v_reasons := public.vote_signals(p_nest_id, p_stock_id, v_user, p_direction);
    if coalesce(array_length(v_reasons, 1), 0) >= 2 then
      update public.votes set check_state = 'held', check_reasons = v_reasons
       where nest_id = p_nest_id and stock_id = p_stock_id and user_id = v_user;
    elsif coalesce(array_length(v_reasons, 1), 0) = 1 then
      update public.votes set check_reasons = v_reasons
       where nest_id = p_nest_id and stock_id = p_stock_id and user_id = v_user;
    end if;
  end if;

  select direction into v_mine from public.votes
   where nest_id = p_nest_id and stock_id = p_stock_id and user_id = v_user;
  v_count := public.vote_counts(p_nest_id, p_stock_id);
  return jsonb_build_object('ok', true, 'mine', v_mine,
                            'up', v_count->'up', 'down', v_count->'down', 'held', v_count->'held');
end;
$$;

-- 결과 읽기: held 칸을 더해요(돌려주는 칸이 바뀌어서 지우고 다시 만들어요).
drop function public.vote_tally(bigint);
create function public.vote_tally(p_nest_id bigint)
returns table (stock_id text, mine text, up bigint, down bigint, held bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with nest as (
    select (closed_at is not null or closes_at <= now()) as is_closed
      from public.nests where id = p_nest_id
  ),
  mine as (
    select v.stock_id, v.direction from public.votes v
     where v.nest_id = p_nest_id and v.user_id = auth.uid()
  ),
  visible as (
    select s.stock_id from public.nest_signals s, nest
     where s.nest_id = p_nest_id
       and (nest.is_closed or s.stock_id in (select m.stock_id from mine m))
  )
  select vis.stock_id,
         (select m.direction from mine m where m.stock_id = vis.stock_id),
         count(v.*) filter (where v.direction = 'up'   and v.check_state in ('ok', 'cleared')),
         count(v.*) filter (where v.direction = 'down' and v.check_state in ('ok', 'cleared')),
         count(v.*) filter (where v.check_state = 'held')
    from visible vis
    left join public.votes v on v.nest_id = p_nest_id and v.stock_id = vis.stock_id
   group by vis.stock_id;
$$;
revoke execute on function public.vote_tally(bigint) from public;
grant execute on function public.vote_tally(bigint) to anon, authenticated;

-- 운영자: 떼어 둔 표를 둥지·종목·방향마다 묶어 보기
create function public.operator_held_votes()
returns table (nest_id bigint, stock_id text, stock_name text, direction text, held bigint, reasons text[], first_at timestamptz, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select v.nest_id, v.stock_id, s.name, v.direction, count(distinct v.user_id),
         array(select distinct unnest(array_agg(r.reason)) order by 1),
         min(v.created_at), max(v.created_at)
    from public.votes v
    join public.stocks s on s.id = v.stock_id
    left join lateral unnest(v.check_reasons) as r(reason) on true
   where v.check_state = 'held'
   group by v.nest_id, v.stock_id, s.name, v.direction
   order by max(v.created_at) desc;
$$;

-- 운영자: 묶음 정하기. cleared(정상으로 넣기) 또는 excluded(빼기)
create function public.review_held_votes(p_nest_id bigint, p_stock_id text, p_direction text, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if p_decision not in ('cleared', 'excluded') then
    return jsonb_build_object('ok', false, 'code', 'bad_decision');
  end if;
  update public.votes set check_state = p_decision
   where nest_id = p_nest_id and stock_id = p_stock_id and direction = p_direction and check_state = 'held';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'count', v_n);
end;
$$;

revoke execute on function public.operator_held_votes() from public, anon, authenticated;
revoke execute on function public.review_held_votes(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.operator_held_votes() to service_role;
grant execute on function public.review_held_votes(bigint, text, text, text) to service_role;

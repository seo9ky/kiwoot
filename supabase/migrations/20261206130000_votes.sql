-- 05-1·05-2 종목 시트와 투표
-- - 종목마다 1표(오른다·내린다). 기본 키 (둥지, 종목, 사람)가 지켜요. 바꾸기는 만들지 않아요(가안).
-- - 투표 결과는 신호(nest_signals) 계산에 쓰지 않아요. 둘은 서로 읽지 않아요.
-- - 열린 둥지에서는 내가 투표한 종목의 결과만 보여요. 닫힌 둥지는 모두에게 보여요(노션 15절).
-- 지우는 SQL 없어요.

-- 처음 참여하는 사람의 프로필 만들기(투표가 채팅보다 먼저일 수 있어요). 화면이 직접 부르지 않아요.
create function public.ensure_profile(p_user_id uuid, p_nickname text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nickname text;
begin
  if exists (select 1 from public.profiles where id = p_user_id) then
    return;
  end if;
  v_nickname := left(coalesce(nullif(btrim(p_nickname), ''), '둥지새'), 12);
  if exists (select 1 from public.profiles where nickname = v_nickname) then
    v_nickname := v_nickname || '#' || lpad((floor(random() * 10000))::int::text, 4, '0');
  end if;
  insert into public.profiles (id, nickname) values (p_user_id, v_nickname)
  on conflict (id) do nothing;
end;
$$;
revoke execute on function public.ensure_profile(uuid, text) from public, anon, authenticated;

-- 결과 세기(내부용)
create function public.vote_counts(p_nest_id bigint, p_stock_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'up',   count(*) filter (where direction = 'up'),
    'down', count(*) filter (where direction = 'down'))
  from public.votes where nest_id = p_nest_id and stock_id = p_stock_id;
$$;
revoke execute on function public.vote_counts(bigint, text) from public, anon, authenticated;

-- 투표하기: 로그인한 본인으로만. 둥지가 열려 있고, 그 둥지의 종목이어야 해요.
-- 돌려주는 값: {ok:false, code} 또는 {ok:true, mine, up, down}
create function public.cast_vote(p_nest_id bigint, p_stock_id text, p_direction text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := auth.uid();
  v_nest  public.nests%rowtype;
  v_mine  text;
  v_count jsonb;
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

  select direction into v_mine from public.votes
   where nest_id = p_nest_id and stock_id = p_stock_id and user_id = v_user;
  v_count := public.vote_counts(p_nest_id, p_stock_id);
  return jsonb_build_object('ok', true, 'mine', v_mine, 'up', v_count->'up', 'down', v_count->'down');
end;
$$;
revoke execute on function public.cast_vote(bigint, text, text, text) from public, anon;
grant execute on function public.cast_vote(bigint, text, text, text) to authenticated;

-- 결과 읽기: 열린 둥지는 내가 투표한 종목만, 닫힌 둥지는 모든 종목
create function public.vote_tally(p_nest_id bigint)
returns table (stock_id text, mine text, up bigint, down bigint)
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
         count(v.*) filter (where v.direction = 'up'),
         count(v.*) filter (where v.direction = 'down')
    from visible vis
    left join public.votes v on v.nest_id = p_nest_id and v.stock_id = vis.stock_id
   group by vis.stock_id;
$$;
revoke execute on function public.vote_tally(bigint) from public;
grant execute on function public.vote_tally(bigint) to anon, authenticated;

-- 33. 지난 발언의 닫힌 둥지 · 08 보관함 묶어 읽기(12/9 석이 요청)
-- 1) open_past_nest(): 2026년 1~9월처럼 이미 지난 발언으로 '그때 열렸다 닫힌' 둥지를 만들어요.
--    연 시각 = 발언 게시 시각, 닫힐 시각 = 닫힌 시각 = 게시 + p_hours(기본 24시간). 지금 열리지 않아서 04 실시간 줄에 '뿅' 생기지 않아요.
--    게시한 지 p_hours가 안 지난 발언은 막아요(그건 open_nest로 지금 열어요). 섹터 없는 발언 · 이미 둥지 있는 발언도 막아요(open_nest와 같은 규칙).
--    report/past_nests.py가 service_role로만 불러요.
-- 2) vote_tally_many() · nest_like_many(): 08 둥지 보관함이 둥지마다 vote_tally() · nest_like_info()를 따로 부르던 것을 한 번에 읽어요.
--    둥지가 수백 개로 늘면 화면을 열 때마다 요청이 수백 번 가요. 안에서 같은 함수를 둥지마다 불러 결과 · 권한 규칙은 그대로예요.
-- 지우는 SQL 없음.

create or replace function public.open_past_nest(p_statement_id bigint, p_hours integer default 24)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stmt  public.statements%rowtype;
  v_id    bigint;
  v_hours integer := greatest(coalesce(p_hours, 24), 1);
  v_close timestamptz;
begin
  select * into v_stmt from public.statements where id = p_statement_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_statement');
  end if;
  select id into v_id from public.nests where statement_id = p_statement_id;
  if v_id is not null then
    return jsonb_build_object('ok', false, 'code', 'already_open', 'nest_id', v_id);
  end if;
  if not exists (select 1 from public.statement_sectors where statement_id = p_statement_id) then
    return jsonb_build_object('ok', false, 'code', 'not_classified');
  end if;
  v_close := v_stmt.published_at + make_interval(hours => v_hours);
  if v_stmt.published_at is null or v_close > now() then
    return jsonb_build_object('ok', false, 'code', 'not_past');
  end if;
  insert into public.nests (statement_id, opened_at, closes_at, closed_at, title, one_line)
  values (p_statement_id, v_stmt.published_at, v_close, v_close,
          coalesce(nullif(btrim(v_stmt.title), ''), '제목 없는 발언'), v_stmt.one_line)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'nest_id', v_id);
end;
$$;

revoke execute on function public.open_past_nest(bigint, integer) from public, anon, authenticated;
grant execute on function public.open_past_nest(bigint, integer) to service_role;

-- 08: 둥지 여럿의 투표 결과. 둥지마다 vote_tally()와 같은 줄에 nest_id를 붙여요(열린 둥지의 '투표 전에는 안 보임' 규칙도 그대로).
-- 표가 하나라도 있는 줄만 돌려줘요. vote_tally()는 닫힌 둥지면 종목마다 0표 줄도 주는데, 둥지 수백 개면 수천 줄이 되어
-- API 한 번의 줄 한도(1,000)에 잘려요. 화면은 줄이 없는 종목을 0표로 봐요.
create or replace function public.vote_tally_many(p_nest_ids bigint[])
returns table(nest_id bigint, stock_id text, mine text, up bigint, down bigint, held bigint)
language sql
stable
set search_path = ''
as $$
  select n.id, t.stock_id, t.mine, t.up, t.down, t.held
  from unnest(coalesce(p_nest_ids, '{}'::bigint[])) as n(id)
  cross join lateral public.vote_tally(n.id) as t
  where t.up + t.down + t.held > 0;
$$;

-- 08: 둥지 여럿의 하트 수. nest_like_info()와 같은 값에 nest_id를 붙여요. 하트가 있는 둥지만 돌려줘요(화면은 없으면 0).
create or replace function public.nest_like_many(p_nest_ids bigint[])
returns table(nest_id bigint, likes bigint, mine boolean)
language sql
stable
set search_path = ''
as $$
  select n.id, l.likes, l.mine
  from unnest(coalesce(p_nest_ids, '{}'::bigint[])) as n(id)
  cross join lateral public.nest_like_info(n.id) as l
  where l.likes > 0;
$$;

revoke execute on function public.vote_tally_many(bigint[]) from public;
revoke execute on function public.nest_like_many(bigint[]) from public;
grant execute on function public.vote_tally_many(bigint[]) to anon, authenticated, service_role;
grant execute on function public.nest_like_many(bigint[]) to anon, authenticated, service_role;

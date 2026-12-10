-- 50. 둥지 시각 맞추기(12/11 석이 요청)
-- 둥지가 열린 시각은 발언의 게시 시각, 닫히는 시각은 그 24시간 뒤예요(12/10 석이, docs/decisions.md).
-- 운영자 '다시 열기'(reopen_nest)로 다시 연 둥지, 수집이 쉬는 사이 올라온 발언을 뒤늦게 연 둥지,
-- 같은 확인 때 한꺼번에 들어와 같은 분에 열린 보도자료 둥지는 이 기준과 어긋나 보여요.
-- retime_nest()가 그런 둥지를 한 개씩 기준에 맞춰요. 관리자가 시킬 때만 불러요(루트 CLAUDE.md 3절 4번).
--
-- retime_nest(p_nest_id, p_published_at, p_dry_run)
--   p_published_at이 없으면: 연 시각을 발언의 게시 시각으로 옮겨요. 닫힐 시각 · 닫힌 시각도 같은 만큼 옮겨요(열려 있던 길이는 그대로).
--   p_published_at이 있으면: 발언의 게시 시각을 그 값으로 바꾸고 둥지를 거기에 맞춰요.
--     목록에 날짜만 있어 게시 시각이 '가져온 시각'인 정책브리핑 보도자료(source_ref가 'press-'로 시작)만 돼요.
--     같은 날(한국시간) 안에서, 가져온 시각보다 늦지 않게만 돼요. 근거(글 번호 · 확인 시각)는 docs/decisions.md에 적어요.
--     X · 트루스소셜 · 백악관처럼 실제 시각이 있는 발언의 게시 시각은 바꾸지 않아요(real_time_source로 거절).
--   옮긴 뒤 닫힐 시각이 이미 지났으면 닫힌 둥지가 돼요(닫힌 시각 = 닫힐 시각, open_past_nest와 같은 모양).
--   p_dry_run이 true면 아무것도 바꾸지 않고 어떻게 바뀔지만 돌려줘요.
--   채팅 · 투표 · 조치 같은 활동 줄은 옮기지도 지우지도 않아요. 새 시각 밖에 남는 채팅 · 투표 줄 수를 돌려줘요
--   (crowd = 가상 이용자, other = 그 밖의 계정). 닫힌 둥지의 채팅은 본인 것만 보여서 화면에는 드러나지 않아요.
-- service_role만 불러요. 지우는 SQL 없음(drop · truncate · delete 없음).

create or replace function public.retime_nest(
  p_nest_id      bigint,
  p_published_at timestamptz default null,
  p_dry_run      boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nest    public.nests%rowtype;
  v_stmt    public.statements%rowtype;
  v_at      timestamptz;
  v_shift   interval;
  v_close   timestamptz;
  v_closed  timestamptz;
  v_end     timestamptz;
  v_set_pub boolean;
  v_changed boolean;
  v_chat    jsonb;
  v_vote    jsonb;
begin
  select * into v_nest from public.nests where id = p_nest_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  select * into v_stmt from public.statements where id = v_nest.statement_id for update;

  v_at := coalesce(p_published_at, v_stmt.published_at);
  if v_at > now() then
    return jsonb_build_object('ok', false, 'code', 'future');
  end if;

  v_set_pub := p_published_at is not null and p_published_at <> v_stmt.published_at;
  if v_set_pub then
    if v_stmt.source_ref not like 'press-%' then
      return jsonb_build_object('ok', false, 'code', 'real_time_source');
    end if;
    if (p_published_at at time zone 'Asia/Seoul')::date <> (v_stmt.published_at at time zone 'Asia/Seoul')::date then
      return jsonb_build_object('ok', false, 'code', 'other_day');
    end if;
    if v_stmt.collected_at is not null and p_published_at > v_stmt.collected_at then
      return jsonb_build_object('ok', false, 'code', 'after_collected');
    end if;
  end if;

  v_shift := v_at - v_nest.opened_at;
  v_close := v_nest.closes_at + v_shift;
  v_closed := case
    when v_nest.closed_at is not null then v_nest.closed_at + v_shift
    when v_close <= now() then v_close
    else null
  end;
  v_end := least(v_close, coalesce(v_closed, v_close));
  v_changed := v_set_pub
    or v_at <> v_nest.opened_at
    or v_close <> v_nest.closes_at
    or v_closed is distinct from v_nest.closed_at;

  select jsonb_build_object(
           'crowd', count(*) filter (where c.user_id is not null),
           'other', count(*) filter (where c.user_id is null))
    into v_chat
    from public.chat_messages m
    left join public.crowd_users c on c.user_id = m.user_id
   where m.nest_id = p_nest_id and (m.created_at < v_at or m.created_at >= v_end);

  select jsonb_build_object(
           'crowd', count(*) filter (where c.user_id is not null),
           'other', count(*) filter (where c.user_id is null))
    into v_vote
    from public.votes v
    left join public.crowd_users c on c.user_id = v.user_id
   where v.nest_id = p_nest_id and (v.created_at < v_at or v.created_at >= v_end);

  if v_changed and not coalesce(p_dry_run, false) then
    if v_set_pub then
      update public.statements set published_at = p_published_at where id = v_stmt.id;
    end if;
    update public.nests
       set opened_at = v_at, closes_at = v_close, closed_at = v_closed
     where id = p_nest_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'nest_id', p_nest_id,
    'changed', v_changed,
    'dry_run', coalesce(p_dry_run, false),
    'open', v_closed is null and v_close > now(),
    'was', jsonb_build_object(
      'published_at', v_stmt.published_at, 'opened_at', v_nest.opened_at,
      'closes_at', v_nest.closes_at, 'closed_at', v_nest.closed_at),
    'to', jsonb_build_object(
      'published_at', v_at, 'opened_at', v_at,
      'closes_at', v_close, 'closed_at', v_closed),
    'outside', jsonb_build_object('chat', v_chat, 'votes', v_vote)
  );
end;
$$;

revoke execute on function public.retime_nest(bigint, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.retime_nest(bigint, timestamptz, boolean) to service_role;

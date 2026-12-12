-- DB 변경 52번 · 들렀다 간 가상 이용자를 조회수에만 남기기 (12/12 석이 요청, 가안)
--
-- 왜: 가상 이용자는 채팅방에 들어와 있을 때(crowd_seen, 38번)만 조회수에 들어가서, 조회수가 지금 보는 사람 수와 거의 같았어요.
--     엔진이 '들렀다 간 사람'(무리 가운데 그 시각까지 둥지를 한 번 본 사람)을 이 함수로 넘기면 조회수에만 남고,
--     지금 보는 사람 수(crowd_presence)에는 들어가지 않아요.
-- 무엇: crowd_viewed(둥지, 가상 이용자 id 목록) → 새로 남긴 줄 수.
--   - crowd_users에 있는 계정만, 열린 둥지에만 남겨요. 한 사람이 한 둥지에 1번(on conflict do nothing).
--   - 한 번에 500명까지. service_role만 불러요.
-- 지우는 SQL 없음. 표를 새로 만들거나 바꾸지 않아요.

create function public.crowd_viewed(p_nest_id bigint, p_user_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_done integer;
begin
  if coalesce(array_length(p_user_ids, 1), 0) > 500 then
    return 0;
  end if;
  if not exists (select 1 from public.nests n
                  where n.id = p_nest_id and n.closed_at is null and n.closes_at > now()) then
    return 0;
  end if;
  insert into public.nest_views (nest_id, user_id)
  select p_nest_id, c.user_id
    from public.crowd_users c
   where c.user_id = any (coalesce(p_user_ids, '{}'::uuid[]))
  on conflict (nest_id, user_id) do nothing;
  get diagnostics v_done = row_count;
  return v_done;
end;
$$;
revoke execute on function public.crowd_viewed(bigint, uuid[]) from public, anon, authenticated;
grant execute on function public.crowd_viewed(bigint, uuid[]) to service_role;
comment on function public.crowd_viewed(bigint, uuid[]) is
  '들렀다 간 가상 이용자를 조회수(nest_views)에만 남겨요(12/12 석이, 가안). 엔진만 불러요.';

-- 32. 닫힌 둥지에도 게시물 하트(12/8 석이 요청)
-- 22번 set_nest_like()에서 '닫힌 둥지는 안 됨' 확인만 뺐어요. 나머지(로그인 · 1분에 30번 · 한 사람 1번)는 그대로예요.
-- create or replace라 돌려주는 모양은 같아요. 지우는 SQL 없음(취소는 본인 하트 한 줄만 지움, 22번과 같음).
-- 하트는 신호 · 투표 결과에 쓰지 않아요.

create or replace function public.set_nest_like(p_nest_id bigint, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_recent integer;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  if not exists (select 1 from public.nests where id = p_nest_id) then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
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

-- 47 · 투표 모이를 종목마다(12/10 저녁 석이 요청)
--
-- 43번은 둥지마다 처음 한 표에만 투표 모이 1개를 줬어요(moi_events의 ref = 둥지 번호).
-- 이제 한 둥지에서 다른 종목에 투표할 때마다 1개씩 줘요(ref = '둥지 번호:종목 id').
-- 종목마다 한 사람 1표라(votes의 (nest_id, stock_id, user_id) 고유) 같은 종목으로 두 번 받을 수는 없어요.
-- 표는 고칠 수 없어서(cast_vote는 새 줄만 넣음) 방향을 바꿔 더 받는 길도 없어요.
--
-- 지난 투표는 다시 세지 않아요(이 파일을 적용한 뒤의 투표부터). 43번이 둥지 번호로 남긴 줄은 그대로라,
-- 이미 받은 투표 모이는 줄지 않아요. 그 둥지의 첫 종목은 둥지 번호 줄로 이미 받은 셈이라, 적용 뒤에는 다른 종목부터 더 받아요.
-- 가상 이용자(crowd_users)의 투표도 같은 트리거를 지나요(43번과 같음). 배지 · 주간 인기 프로필 순위는 5분마다 다시 세요.
--
-- 지우는 SQL 없음(drop · truncate · delete 없음). create or replace 하나예요. 트리거(votes_moi)는 그대로 이 함수를 불러요.

create or replace function public.moi_on_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first_ref text := new.nest_id::text;            -- 43번의 둥지 줄
  v_ref       text := new.nest_id::text || ':' || new.stock_id;
begin
  -- 이 둥지에서 처음 받는 투표 모이면 43번처럼 둥지 번호로 남겨요(적용 전후 같은 둥지에서 첫 종목이 두 번 받지 않게).
  if not exists (
    select 1 from public.moi_events e
     where e.user_id = new.user_id and e.kind = 'vote'
       and (e.ref = v_first_ref or e.ref like v_first_ref || ':%')
  ) then
    v_ref := v_first_ref;
  end if;
  insert into public.moi_events (user_id, kind, ref, amount, created_at)
  values (new.user_id, 'vote', v_ref, 1, coalesce(new.created_at, now()))
  on conflict (user_id, kind, ref) do nothing;
  return new;
end;
$$;
revoke execute on function public.moi_on_vote() from public, anon, authenticated;

comment on table public.moi_events is
  '출석(ref = 서울 날짜) · 투표(ref = 둥지 번호, 그 둥지 두 번째 종목부터 둥지 번호:종목 id)로 받은 모이(12/10, 노션 6절, 가안). 화면은 moi_attend() · my_moi()로만 다뤄요';

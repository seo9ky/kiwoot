-- 45 · 내 제재 풀기(12/10 석이 요청, 시연 · 점검용, 가안)
-- 01 휴대폰 홈의 '설정' 창에서 둥지 지킴이가 나에게 건 조치(채팅 금지 · 채팅 정지 · 7일 채팅 금지 · 임시 이용 정지 ·
-- 영구 이용 정지)를 스스로 풀어요. 리허설 · 시연 중 발표자 계정이 걸렸을 때 새 계정으로 다시 가입하지 않고 이어 가려는 것이에요.
-- - 로그인한 본인의 줄만, 지금 걸려 있는 것(ends_at > now())만 끝내요(ends_at = now()). 임시 이용 정지는 검토 상태를 '풀어 줌'으로.
-- - 줄을 지우지 않아요. 위반 기록(penalties)은 그대로라, 다음 위반은 지금까지의 횟수에 이어서 세요.
-- - 가상 이용자는 브라우저로 로그인하지 않아 이 함수를 부를 수 없어요.
-- 지우는 SQL 없음(drop · truncate · delete 없음).

create function public.lift_my_sanctions()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_n   integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  update public.sanctions
     set ends_at = now(),
         review_state = case when review_state = 'pending' then 'released' else review_state end
   where user_id = v_uid and ends_at > now();
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'lifted', v_n);
end;
$$;
comment on function public.lift_my_sanctions() is
  '로그인한 본인에게 지금 걸린 조치를 모두 끝내요(시연 · 점검용, 01 설정 창). 위반 기록은 그대로예요';
revoke execute on function public.lift_my_sanctions() from public, anon;
grant execute on function public.lift_my_sanctions() to authenticated;

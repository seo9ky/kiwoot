-- 이의제기 (노션 개발 페이지 8절: 조치를 받은 본인에게만 사유·기간·이의제기 버튼, 운영자가 다시 봐요. 가안)
-- 채팅 금지·채팅 정지를 받은 사람이 버튼 하나로 이의제기해요. 글은 받지 않아요(appeal_text는 비워 둬요).
-- 운영자가 '조치 풀기'(accepted) 또는 '그대로 두기'(rejected)로 정해요.
--   조치 풀기: 조치를 지금 끝내고, 그 둥지에서 받은 벌점을 지워요(다시 바로 걸리지 않게).
-- sanctions의 appeal_state·appeal_text 칸은 20261206120000_chat.sql에 이미 있어요.
-- 표를 지우는 SQL은 없어요. review_appeal()은 조치 풀기 때 그 사람·그 둥지의 벌점 줄만 지워요(조건 있는 delete).

-- 이의제기하기(본인, 아직 끝나지 않은 조치, 한 번만)
create function public.appeal_sanction(p_sanction_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_s    public.sanctions%rowtype;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  select * into v_s from public.sanctions where id = p_sanction_id;
  if not found or v_s.user_id <> v_user then
    return jsonb_build_object('ok', false, 'code', 'no_sanction');
  end if;
  if v_s.ends_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'ended');
  end if;
  if v_s.appeal_state <> 'none' then
    return jsonb_build_object('ok', true, 'already', true, 'appeal_state', v_s.appeal_state);
  end if;
  update public.sanctions set appeal_state = 'requested' where id = p_sanction_id;
  return jsonb_build_object('ok', true, 'already', false, 'appeal_state', 'requested');
end;
$$;
revoke execute on function public.appeal_sanction(bigint) from public, anon;
grant execute on function public.appeal_sanction(bigint) to authenticated;

-- 운영자: 이의제기 목록. 벌점을 받은 글의 원문(최근 5개)을 함께 보여요(운영자에게만).
create function public.operator_appeals()
returns table (
  id bigint, nest_id bigint, nickname text, kind text, minutes integer,
  ends_at timestamptz, reason text, messages jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.nest_id, p.nickname, s.kind, s.minutes, s.ends_at, s.reason,
         coalesce((
           select jsonb_agg(jsonb_build_object('body', x.body, 'points', x.points, 'reason', x.reason)
                            order by x.created_at desc)
             from (
               select m.body, pe.points, pe.reason, pe.created_at
                 from public.penalties pe
                 left join public.chat_messages m on m.id = pe.message_id
                where pe.user_id = s.user_id and pe.nest_id = s.nest_id
                order by pe.created_at desc
                limit 5
             ) x
         ), '[]'::jsonb)
    from public.sanctions s
    join public.profiles p on p.id = s.user_id
   where s.appeal_state = 'requested'
   order by s.starts_at desc;
$$;

-- 운영자: 이의제기 정하기. accepted(조치 풀기) 또는 rejected(그대로 두기)
create function public.review_appeal(p_sanction_id bigint, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.sanctions%rowtype;
  v_n integer := 0;
begin
  if p_decision not in ('accepted', 'rejected') then
    return jsonb_build_object('ok', false, 'code', 'bad_decision');
  end if;
  select * into v_s from public.sanctions where id = p_sanction_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_sanction');
  end if;
  if v_s.appeal_state <> 'requested' then
    return jsonb_build_object('ok', false, 'code', 'not_requested');
  end if;

  if p_decision = 'accepted' then
    update public.sanctions
       set appeal_state = 'accepted', ends_at = least(ends_at, now())
     where id = p_sanction_id;
    delete from public.penalties where user_id = v_s.user_id and nest_id = v_s.nest_id;
    get diagnostics v_n = row_count;
  else
    update public.sanctions set appeal_state = 'rejected' where id = p_sanction_id;
  end if;
  return jsonb_build_object('ok', true, 'removed_penalties', v_n);
end;
$$;

revoke execute on function public.operator_appeals() from public, anon, authenticated;
revoke execute on function public.review_appeal(bigint, text) from public, anon, authenticated;
grant execute on function public.operator_appeals() to service_role;
grant execute on function public.review_appeal(bigint, text) to service_role;

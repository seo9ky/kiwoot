-- 29. 신고 누적 채팅 금지(12/7 석이 요청, 가안): 한 채팅에 다른 이용자 3명이 신고하면 글쓴이를 그 둥지에서 5분 채팅 금지해요.
-- 한 채팅에 한 번만 걸어요(sanctions.report_message_id). 이미 채팅 금지 · 정지 중이면 겹쳐 걸지 않아요.
-- 운영자가 '문제없음'(kept)으로 정한 신고는 세지 않아요. 벌점은 주지 않아요(벌점은 둥지 지킴이 판정만).
-- 걸리면 채널 'nest:<id>'로 'sanction' 알림을 보내요(누구인지는 보내지 않아요). 본인 화면은 알림을 받고 내 조치를 다시 읽어 06-3 카드를 띄워요.
-- 적용할 때 열린 둥지에서 이미 신고 3명이 넘은 채팅에도 한 번 걸어요(맨 아래).
-- 지우는 SQL 없음(drop · truncate · delete 없음).

alter table public.sanctions
  add column report_message_id bigint references public.chat_messages (id) on delete set null;
create unique index sanctions_report_message_idx on public.sanctions (report_message_id)
  where report_message_id is not null;
comment on column public.sanctions.report_message_id is '신고 누적으로 건 조치면 그 채팅 번호(한 채팅에 한 번)';

-- 신고 수를 보고 걸어요. report_chat()과 적용할 때만 불러요.
create function public.mute_by_reports(p_message_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg     public.chat_messages%rowtype;
  v_nest    public.nests%rowtype;
  v_reports integer;
  v_s       public.sanctions%rowtype;
begin
  select * into v_msg from public.chat_messages where id = p_message_id;
  if not found then
    return null;
  end if;
  select * into v_nest from public.nests where id = v_msg.nest_id;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return null;
  end if;
  select count(distinct user_id) into v_reports from public.chat_reports
   where message_id = p_message_id and outcome is distinct from 'kept';
  if v_reports < 3 then
    return null;
  end if;
  if exists (select 1 from public.sanctions where report_message_id = p_message_id) then
    return null;
  end if;
  if exists (select 1 from public.sanctions
              where user_id = v_msg.user_id and ends_at > now()
                and (kind = 'mute' or nest_id = v_msg.nest_id)) then
    return null;
  end if;

  insert into public.sanctions (user_id, nest_id, kind, minutes, ends_at, reason, report_message_id)
  values (v_msg.user_id, v_msg.nest_id, 'mute', 5, now() + interval '5 minutes', '신고 누적 3건', p_message_id)
  returning * into v_s;

  begin
    perform realtime.send(jsonb_build_object('kind', 'mute', 'minutes', 5), 'sanction', 'nest:' || v_msg.nest_id, true);
  exception when others then
    null; -- 알림이 실패해도 조치는 남아요(본인 화면은 다시 읽을 때 맞춰요)
  end;
  return jsonb_build_object('kind', v_s.kind, 'minutes', v_s.minutes, 'ends_at', v_s.ends_at);
end;
$$;
revoke execute on function public.mute_by_reports(bigint) from public, anon, authenticated;

-- 신고하기: 20261206170000_chat_reports.sql과 같고, 넣은 뒤 mute_by_reports()를 불러요.
create or replace function public.report_chat(p_message_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := auth.uid();
  v_msg   public.chat_messages%rowtype;
  v_nest  public.nests%rowtype;
  v_recent integer;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  select * into v_msg from public.chat_messages where id = p_message_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_message');
  end if;
  select * into v_nest from public.nests where id = v_msg.nest_id;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if v_msg.user_id = v_user then
    return jsonb_build_object('ok', false, 'code', 'own_message');
  end if;
  if v_msg.state in ('hidden', 'blocked') then
    return jsonb_build_object('ok', false, 'code', 'already_hidden');
  end if;
  if exists (select 1 from public.chat_reports where message_id = p_message_id and user_id = v_user) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select count(*) into v_recent from public.chat_reports
   where user_id = v_user and created_at > now() - interval '10 minutes';
  if v_recent >= 10 then
    return jsonb_build_object('ok', false, 'code', 'too_many');
  end if;

  insert into public.chat_reports (message_id, nest_id, user_id)
  values (p_message_id, v_msg.nest_id, v_user)
  on conflict (message_id, user_id) do nothing;
  perform public.mute_by_reports(p_message_id);
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;
revoke execute on function public.report_chat(bigint) from public, anon;
grant execute on function public.report_chat(bigint) to authenticated;

-- 적용할 때 한 번: 열린 둥지에서 이미 신고 3명이 넘은 채팅(가리지 않은 것)에 걸어요.
select public.mute_by_reports(m.id)
  from public.chat_messages m
  join public.nests n on n.id = m.nest_id
 where n.closed_at is null and n.closes_at > now()
   and m.state not in ('hidden', 'blocked')
   and (select count(distinct r.user_id) from public.chat_reports r
         where r.message_id = m.id and r.outcome is distinct from 'kept') >= 3
 order by m.id;

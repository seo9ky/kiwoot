-- 채팅 신고 (노션 개발 페이지 15절 '여유'의 chat_reports, 8절 얼리기 조건 4. 가안)
-- 이용자가 남의 채팅을 길게 눌러 신고해요. 한 글에 한 사람 1번, 10분에 10번까지(가안).
-- 신고는 두 곳에 쓰여요:
--   1 채팅창 자동 얼리기 조건 4: 최근 1분 신고 5건 이상
--   2 운영자 화면 '신고된 채팅': 운영자가 '가리기' 또는 '문제없음'으로 정해요
-- 신고한 사람은 운영자와 서버만 알아요. 화면에는 신고 건수도 보이지 않아요.
-- 지우는 SQL 없어요(check_auto_freeze는 create or replace로 고쳐요).

create table public.chat_reports (
  id          bigint generated always as identity primary key,
  message_id  bigint      not null references public.chat_messages (id) on delete cascade,
  nest_id     bigint      not null references public.nests (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  outcome     text        check (outcome in ('hidden', 'kept')),   -- 운영자가 정한 것. 비어 있으면 아직
  created_at  timestamptz not null default now(),
  unique (message_id, user_id)
);
create index chat_reports_nest_created_idx on public.chat_reports (nest_id, created_at desc);
create index chat_reports_user_created_idx on public.chat_reports (user_id, created_at desc);
create index chat_reports_open_idx on public.chat_reports (message_id) where outcome is null;
alter table public.chat_reports enable row level security;
comment on table public.chat_reports is '채팅 신고. 화면은 직접 읽거나 쓰지 않고 report_chat()으로만 넣어요';
-- 정책·GRANT를 두지 않아요: 화면은 report_chat()만 불러요.

-- 신고하기(로그인한 이용자)
create function public.report_chat(p_message_id bigint)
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
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;
revoke execute on function public.report_chat(bigint) from public, anon;
grant execute on function public.report_chat(bigint) to authenticated;

-- 운영자: 신고된 채팅(아직 정하지 않은 것). 원문은 운영자에게만 보여요.
create function public.operator_reported_chat(p_limit integer default 50)
returns table (
  id bigint, nest_id bigint, nickname text, body text, state text,
  reports bigint, first_at timestamptz, last_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.nest_id, p.nickname, m.body, m.state,
         count(*), min(r.created_at), max(r.created_at)
    from public.chat_reports r
    join public.chat_messages m on m.id = r.message_id
    join public.profiles p on p.id = m.user_id
   where r.outcome is null
   group by m.id, m.nest_id, p.nickname, m.body, m.state
   order by count(*) desc, max(r.created_at) desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

-- 운영자: 신고된 채팅 정하기. hidden(가리기: 가린 채팅으로 바꿈) 또는 kept(문제없음)
-- 가리기는 벌점을 주지 않아요(벌점은 둥지 지킴이 판정만 줘요. 가안).
create function public.review_reported_chat(p_message_id bigint, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg public.chat_messages%rowtype;
  v_n   integer;
begin
  if p_decision not in ('hidden', 'kept') then
    return jsonb_build_object('ok', false, 'code', 'bad_decision');
  end if;
  select * into v_msg from public.chat_messages where id = p_message_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_message');
  end if;

  update public.chat_reports set outcome = p_decision
   where message_id = p_message_id and outcome is null;
  get diagnostics v_n = row_count;

  if p_decision = 'hidden' and v_msg.state not in ('hidden', 'blocked') then
    update public.chat_messages
       set state = 'hidden', shown_body = null, review_state = 'confirmed'
     where id = p_message_id;
    return jsonb_build_object('ok', true, 'count', v_n, 'hidden', true, 'nest_id', v_msg.nest_id);
  end if;
  return jsonb_build_object('ok', true, 'count', v_n, 'hidden', false, 'nest_id', v_msg.nest_id);
end;
$$;

revoke execute on function public.operator_reported_chat(integer) from public, anon, authenticated;
revoke execute on function public.review_reported_chat(bigint, text) from public, anon, authenticated;
grant execute on function public.operator_reported_chat(integer) to service_role;
grant execute on function public.review_reported_chat(bigint, text) to service_role;

-- 채팅창 자동 얼리기: 조건 4(최근 1분 신고 5건 이상)를 더해요.
-- 글이 적어도 신고가 5건 이상이면 봐요.
create or replace function public.check_auto_freeze()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nest     record;
  v_recent   integer;
  v_before   integer;
  v_hidden   integer;
  v_same     integer;
  v_reports  integer;
  v_reasons  text[];
  v_freeze   jsonb;
  v_count    integer := 0;
begin
  for v_nest in
    select n.id from public.nests n
     where n.closed_at is null and n.closes_at > now()
       and not exists (select 1 from public.nest_freezes f where f.nest_id = n.id and f.ends_at > now())
  loop
    select count(*),
           count(*) filter (where state in ('hidden', 'blocked'))
      into v_recent, v_hidden
      from public.chat_messages
     where nest_id = v_nest.id and created_at > now() - interval '1 minute';

    select count(*) into v_reports from public.chat_reports
     where nest_id = v_nest.id and created_at > now() - interval '1 minute';

    continue when v_recent < 5 and v_reports < 5;

    select count(*) into v_before from public.chat_messages
     where nest_id = v_nest.id
       and created_at > now() - interval '11 minutes'
       and created_at <= now() - interval '1 minute';

    select coalesce(max(c), 0) into v_same from (
      select count(*) as c from public.chat_messages
       where nest_id = v_nest.id and created_at > now() - interval '1 minute'
       group by lower(regexp_replace(body, '\s+', '', 'g'))
    ) t;

    v_reasons := '{}';
    if v_recent >= 5 then
      if v_recent >= 3 * (v_before / 10.0) then
        v_reasons := array_append(v_reasons, 'speed_3x');
      end if;
      if v_hidden::numeric / v_recent >= 0.15 then
        v_reasons := array_append(v_reasons, 'hidden_15pct');
      end if;
      if v_same::numeric / v_recent >= 0.20 then
        v_reasons := array_append(v_reasons, 'same_text_20pct');
      end if;
    end if;
    if v_reports >= 5 then
      v_reasons := array_append(v_reasons, 'reports_5');
    end if;

    if coalesce(array_length(v_reasons, 1), 0) >= 2 then
      v_freeze := public.freeze_nest(v_nest.id, v_reasons);
      perform realtime.send(jsonb_build_object('endsAt', v_freeze->>'ends_at', 'auto', true),
                            'freeze', 'nest:' || v_nest.id, true);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

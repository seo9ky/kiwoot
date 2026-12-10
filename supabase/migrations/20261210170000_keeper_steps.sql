-- 둥지 지킴이 조치 단계와 과열 대응(12/10 석이가 정함, 노션 '둥지지킴이 (관리감독) 기획 및 기술' 4 · 5절).
--
-- 바뀌는 것
--   1 설정값 'keeper'(app_settings): 단계별 조치 · 시간 · 레드라인 규칙 · 선거 기간 · 과열 기준. 다시 배포하지 않고 바꿔요.
--   2 위반 횟수: 벌점이 붙은 판정(벌점 줄) 하나가 위반 한 번이에요. 최근 90일(설정)의 위반 수로 조치를 정해요.
--        1회 가림 + 경고 사유 안내(조치 없음) · 2회 그 둥지 10분 채팅 금지 · 3회 그 둥지 닫힐 때까지 채팅 금지
--        4회 7일간 모든 둥지 채팅 금지 · 5회 이상 임시 이용 정지 → 운영자 검토 뒤 영구 이용 정지
--      레드라인(폭력 위협 · 주민등록번호 · 불법 광고 · 사칭 · 원금 · 수익 보장)은 횟수와 상관없이 바로 임시 이용 정지 + 운영자 검토.
--   3 조치 종류: mute(그 둥지, 분) · stop(그 둥지, 닫힐 때까지) · week(모든 둥지, 7일) · suspend(모든 둥지, 운영자 검토 전까지)
--      · ban(영구 이용 정지). 화면 이름은 채팅 금지 · 채팅 정지 · 7일 채팅 금지 · 임시 이용 정지 · 영구 이용 정지.
--      채팅 금지(mute)는 이제 그 둥지에서만이에요(전에는 모든 둥지).
--   4 이의제기를 받아들이면 그 조치를 부른 위반 기록(벌점 줄)을 지우고 조치를 끝내요(다시 셈).
--      전에는 그 사람 · 그 둥지의 벌점 줄을 모두 지웠어요.
--   5 과열: 조건 셋(글 속도 평소 3배 · 가린 채팅 15% 이상 · 5분 안 신고 몰림) 가운데 둘이면
--      슬로우 모드(4초에 한 글) → 그래도 과열이면 얼리기 1분 → 한 시간 안에 다시 과열이면 얼리기 2분.
--      바쁘기만 한 방(조건 하나)은 건드리지 않아요. 같은 문장 조건은 뺐어요(노션 5절에 없음).
--
-- 지우는 SQL: drop constraint 두 개(sanctions의 kind · minutes 검사를 넓히려고, 데이터는 안 지움),
--   review_appeal()의 조건 있는 delete(받아들인 조치의 벌점 줄 하나, 예전 줄은 그 사람 · 그 둥지 벌점 줄).
--   drop table · truncate · 조건 없는 delete 없음.

-- ── 1 설정값 ─────────────────────────────────────────────────────────
-- 값은 노션 4 · 5절 그대로이고, 노션에 숫자가 없는 곳(신고 몰림 5명, 슬로우 모드 5분)은 가안이에요.
insert into public.app_settings (key, value) values ('keeper', jsonb_build_object(
  'window_days', 90,
  'mute_minutes', 10,
  'week_days', 7,
  'suspend_at', 5,
  'redline_rules', jsonb_build_array('violent_threat', 'personal_id_number', 'illegal_ad', 'impersonation', 'fraud_guarantee'),
  'election', false,
  'slow_seconds', 4,
  'slow_minutes', 5,
  'freeze_minutes', jsonb_build_array(1, 2),
  'refreeze_minutes', 60,
  'speed_times', 3,
  'hidden_ratio', 0.15,
  'report_users_5m', 5
))
on conflict (key) do nothing;
comment on table public.app_settings is
  '서비스 설정(서버만). crowd: 가상 이용자 활동 엔진(가안). keeper: 둥지 지킴이 조치 단계 · 레드라인 · 선거 기간 · 과열 기준';

-- 설정 한 칸 읽기(내부용). 없거나 모양이 틀리면 기본값.
create function public.keeper_setting(p_key text, p_default jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value -> p_key from public.app_settings where key = 'keeper'), p_default);
$$;
revoke execute on function public.keeper_setting(text, jsonb) from public, anon, authenticated;

-- 서버가 읽는 설정 전체(채팅 보내기가 선거 기간을 읽어요). 운영자 화면이 보여 줘요.
create function public.keeper_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value from public.app_settings where key = 'keeper'), '{}'::jsonb);
$$;
revoke execute on function public.keeper_settings() from public, anon, authenticated;
grant execute on function public.keeper_settings() to service_role;

-- 설정 고치기(운영자 화면, 서버만). 받은 칸만 덮어써요. 숫자 칸은 1 이상, 선거 기간은 참 · 거짓만.
create function public.set_keeper_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_val jsonb;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'bad_patch');
  end if;
  for v_key, v_val in select * from jsonb_each(p_patch) loop
    if v_key = 'election' then
      if jsonb_typeof(v_val) <> 'boolean' then
        return jsonb_build_object('ok', false, 'code', 'bad_value', 'key', v_key);
      end if;
    elsif v_key in ('window_days', 'mute_minutes', 'week_days', 'suspend_at', 'slow_seconds', 'slow_minutes',
                    'refreeze_minutes', 'speed_times', 'report_users_5m') then
      if jsonb_typeof(v_val) <> 'number' or (v_val #>> '{}')::numeric < 1 then
        return jsonb_build_object('ok', false, 'code', 'bad_value', 'key', v_key);
      end if;
    elsif v_key = 'hidden_ratio' then
      if jsonb_typeof(v_val) <> 'number' or (v_val #>> '{}')::numeric <= 0 or (v_val #>> '{}')::numeric > 1 then
        return jsonb_build_object('ok', false, 'code', 'bad_value', 'key', v_key);
      end if;
    elsif v_key in ('redline_rules', 'freeze_minutes') then
      if jsonb_typeof(v_val) <> 'array' then
        return jsonb_build_object('ok', false, 'code', 'bad_value', 'key', v_key);
      end if;
    else
      return jsonb_build_object('ok', false, 'code', 'unknown_key', 'key', v_key);
    end if;
  end loop;
  insert into public.app_settings (key, value) values ('keeper', p_patch)
  on conflict (key) do update set value = public.app_settings.value || excluded.value;
  return jsonb_build_object('ok', true, 'settings', public.keeper_settings());
end;
$$;
revoke execute on function public.set_keeper_settings(jsonb) from public, anon, authenticated;
grant execute on function public.set_keeper_settings(jsonb) to service_role;

-- ── 2 조치 표 넓히기 ─────────────────────────────────────────────────
alter table public.sanctions drop constraint if exists sanctions_kind_check;
alter table public.sanctions add constraint sanctions_kind_check
  check (kind in ('mute', 'stop', 'week', 'suspend', 'ban'));
alter table public.sanctions drop constraint if exists sanctions_minutes_check;
alter table public.sanctions add constraint sanctions_minutes_check
  check (minutes is null or minutes between 1 and 1440);
alter table public.sanctions
  add column penalty_id   bigint references public.penalties (id) on delete set null,
  add column review_state text check (review_state in ('pending', 'banned', 'released'));
create index sanctions_penalty_id_idx on public.sanctions (penalty_id);
create index sanctions_review_idx on public.sanctions (review_state) where review_state = 'pending';
comment on table public.sanctions is
  '조치: mute 그 둥지 채팅 금지(분) · stop 그 둥지 닫힐 때까지 · week 모든 둥지 7일 · suspend 임시 이용 정지(운영자 검토 전까지) · ban 영구 이용 정지';
comment on column public.sanctions.penalty_id is '이 조치를 부른 위반(벌점 줄). 이의제기를 받아들이면 이 줄을 지워요';
comment on column public.sanctions.review_state is '임시 이용 정지의 운영자 검토: pending · banned(영구 이용 정지로) · released(풀어 줌)';

-- 임시 이용 정지 · 영구 이용 정지는 끝나는 때가 없어서 먼 날로 적어요(화면이 날짜로 읽을 수 있게).
create function public.keeper_far_future()
returns timestamptz
language sql
immutable
set search_path = ''
as $$ select timestamptz '2999-12-31 00:00:00+00' $$;

-- 지금 걸린 모든 둥지 조치(7일 금지 · 임시 · 영구 정지) 가운데 가장 무거운 것(내부용).
create function public.global_sanction(p_user_id uuid)
returns table (kind text, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.kind, s.ends_at from public.sanctions s
   where s.user_id = p_user_id and s.kind in ('week', 'suspend', 'ban') and s.ends_at > now()
   order by case s.kind when 'ban' then 0 when 'suspend' then 1 else 2 end, s.ends_at desc
   limit 1;
$$;
revoke execute on function public.global_sanction(uuid) from public, anon, authenticated;

-- ── 3 위반 횟수로 조치 정하기 ─────────────────────────────────────────
-- post_chat() · edit_chat() · hide_chat_late()가 부르는 그 함수예요(모양 같음).
-- 돌려주는 값: {points_total, violations, warning, redline, sanction: null 또는 {kind, minutes, ends_at, reason}}
--   warning: 이번이 첫 위반이라 경고만 했는지(화면이 경고 사유 안내를 띄워요)
create or replace function public.add_penalty(p_user_id uuid, p_nest_id bigint, p_message_id bigint, p_points integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total    integer;
  v_count    integer;
  v_pen_id   bigint;
  v_redline  boolean := false;
  v_kind     text;
  v_minutes  integer;
  v_ends     timestamptz;
  v_reason   text;
  v_nest     public.nests%rowtype;
  v_global   record;
  v_s        public.sanctions%rowtype;
  v_window   integer := greatest(coalesce((public.keeper_setting('window_days', '90') #>> '{}')::integer, 90), 1);
  v_suspend  integer := greatest(coalesce((public.keeper_setting('suspend_at', '5') #>> '{}')::integer, 5), 2);
begin
  if coalesce(p_points, 0) <= 0 then
    select coalesce(sum(points), 0) into v_total from public.penalties
     where user_id = p_user_id and expires_at > now();
    return jsonb_build_object('points_total', v_total, 'sanction', null, 'violations', null,
                              'warning', false, 'redline', false);
  end if;

  insert into public.penalties (user_id, nest_id, message_id, points, reason)
  values (p_user_id, p_nest_id, p_message_id, p_points, coalesce(p_reason, '채팅 판정'))
  returning id into v_pen_id;

  select coalesce(sum(points), 0) into v_total from public.penalties
   where user_id = p_user_id and expires_at > now();
  select count(*) into v_count from public.penalties
   where user_id = p_user_id and points > 0 and created_at > now() - make_interval(days => v_window);

  if p_message_id is not null then
    select coalesce(m.rule_hits && array(
             select jsonb_array_elements_text(public.keeper_setting('redline_rules', '[]'))), false)
      into v_redline
      from public.chat_messages m where m.id = p_message_id;
    v_redline := coalesce(v_redline, false);
  end if;

  select * into v_nest from public.nests where id = p_nest_id;
  select * into v_global from public.global_sanction(p_user_id);

  if v_redline or v_count >= v_suspend then
    -- 임시 이용 정지: 이미 임시 · 영구 정지 중이면 겹쳐 걸지 않아요
    if v_global.kind is null or v_global.kind = 'week' then
      v_kind := 'suspend';
      v_ends := public.keeper_far_future();
      v_reason := case when v_redline then '레드라인 · 운영자 검토' else '위반 ' || v_count || '회 · 운영자 검토' end;
    end if;
  elsif v_count = v_suspend - 1 then
    if v_global.kind is null then
      v_kind := 'week';
      v_ends := now() + make_interval(days => greatest(coalesce((public.keeper_setting('week_days', '7') #>> '{}')::integer, 7), 1));
      v_reason := '위반 ' || v_count || '회';
    end if;
  elsif v_count = 3 then
    if v_global.kind is null and v_nest.closed_at is null and v_nest.closes_at > now()
       and not exists (select 1 from public.sanctions
                        where user_id = p_user_id and nest_id = p_nest_id and kind = 'stop' and ends_at > now()) then
      v_kind := 'stop';
      v_ends := v_nest.closes_at;
      v_reason := '위반 ' || v_count || '회';
    end if;
  elsif v_count = 2 then
    if v_global.kind is null then
      v_kind := 'mute';
      v_minutes := greatest(coalesce((public.keeper_setting('mute_minutes', '10') #>> '{}')::integer, 10), 1);
      v_ends := now() + make_interval(mins => v_minutes);
      v_reason := '위반 ' || v_count || '회';
    end if;
  end if;

  if v_kind is null then
    return jsonb_build_object('points_total', v_total, 'violations', v_count,
                              'warning', v_count = 1 and not v_redline, 'redline', v_redline,
                              'sanction', null);
  end if;

  insert into public.sanctions (user_id, nest_id, kind, minutes, ends_at, reason, penalty_id, review_state)
  values (p_user_id, p_nest_id, v_kind, v_minutes, v_ends, v_reason, v_pen_id,
          case when v_kind = 'suspend' then 'pending' end)
  returning * into v_s;
  return jsonb_build_object(
    'points_total', v_total, 'violations', v_count, 'warning', false, 'redline', v_redline,
    'sanction', jsonb_build_object('kind', v_s.kind, 'minutes', v_s.minutes,
                                   'ends_at', v_s.ends_at, 'reason', v_s.reason));
end;
$$;
revoke execute on function public.add_penalty(uuid, bigint, bigint, integer, text) from public, anon, authenticated;

-- ── 4 슬로우 모드 ────────────────────────────────────────────────────
create table public.nest_slowmodes (
  id         bigint generated always as identity primary key,
  nest_id    bigint      not null references public.nests (id) on delete cascade,
  seconds    integer     not null check (seconds between 1 and 60),
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz not null,
  reasons    text[]      not null default '{}'
);
create index nest_slowmodes_nest_id_idx on public.nest_slowmodes (nest_id, ends_at);
comment on table public.nest_slowmodes is '슬로우 모드(과열 첫 단계): 한 사람이 seconds초에 한 글만 보내요';
alter table public.nest_slowmodes enable row level security;
create policy "누구나 읽기" on public.nest_slowmodes for select to anon, authenticated using (true);
grant select on table public.nest_slowmodes to anon, authenticated;
grant select, insert, update on table public.nest_slowmodes to service_role;

-- 문 앞 확인(내부용): post_chat()과 edit_chat()이 같이 써요. 걸리면 {ok:false, code, ends_at[, seconds]}, 아니면 null.
create function public.chat_gate(p_user_id uuid, p_nest_id bigint, p_check_slow boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_until  timestamptz;
  v_global record;
  v_slow   integer;
  v_last   timestamptz;
begin
  select * into v_global from public.global_sanction(p_user_id);
  if v_global.kind is not null then
    return jsonb_build_object('ok', false,
      'code', case v_global.kind when 'ban' then 'banned' when 'suspend' then 'suspended' else 'muted_all' end,
      'ends_at', v_global.ends_at);
  end if;
  select max(ends_at) into v_until from public.sanctions
   where user_id = p_user_id and nest_id = p_nest_id and kind = 'stop' and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'stopped', 'ends_at', v_until);
  end if;
  select max(ends_at) into v_until from public.sanctions
   where user_id = p_user_id and nest_id = p_nest_id and kind = 'mute' and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'muted', 'ends_at', v_until);
  end if;
  select max(ends_at) into v_until from public.nest_freezes
   where nest_id = p_nest_id and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'frozen', 'ends_at', v_until);
  end if;
  if p_check_slow then
    select max(seconds) into v_slow from public.nest_slowmodes
     where nest_id = p_nest_id and ends_at > now();
    if v_slow is not null then
      select max(created_at) into v_last from public.chat_messages
       where user_id = p_user_id and nest_id = p_nest_id;
      if v_last is not null and v_last > now() - make_interval(secs => v_slow) then
        return jsonb_build_object('ok', false, 'code', 'slow', 'seconds', v_slow,
                                  'ends_at', v_last + make_interval(secs => v_slow));
      end if;
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function public.chat_gate(uuid, bigint, boolean) from public, anon, authenticated;

-- ── 5 채팅 보내기 · 고치기의 문 앞 확인 ──────────────────────────────────
create or replace function public.post_chat(
  p_nest_id      bigint,
  p_user_id      uuid,
  p_nickname     text,
  p_body         text,
  p_shown_body   text,
  p_state        text,
  p_rule_hits    text[],
  p_model_scores jsonb,
  p_judge_ms     integer,
  p_points       integer,
  p_reason       text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nest  public.nests%rowtype;
  v_gate  jsonb;
  v_msg   public.chat_messages%rowtype;
  v_pen   jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('kiwoot-chat:' || p_user_id::text, 0));

  -- 문 앞 확인 1: 둥지가 열려 있는지
  select * into v_nest from public.nests where id = p_nest_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;

  -- 문 앞 확인 2: 이용 정지 · 7일 금지 · 채팅 정지 · 채팅 금지 · 얼리기 · 슬로우 모드
  v_gate := public.chat_gate(p_user_id, p_nest_id, true);
  if v_gate is not null then
    return v_gate;
  end if;

  -- 문 앞 확인 3: 속도(1초에 1건, 가안)
  if exists (select 1 from public.chat_messages
              where user_id = p_user_id and created_at > now() - interval '1 second') then
    return jsonb_build_object('ok', false, 'code', 'too_fast');
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    perform public.ensure_profile(p_user_id, p_nickname);
  end if;

  insert into public.chat_messages (nest_id, user_id, body, shown_body, state, rule_hits, model_scores, judge_ms)
  values (p_nest_id, p_user_id, p_body,
          case when p_state in ('hidden', 'blocked') then null else p_shown_body end,
          p_state, coalesce(p_rule_hits, '{}'), p_model_scores, p_judge_ms)
  returning * into v_msg;

  v_pen := public.add_penalty(p_user_id, p_nest_id, v_msg.id, p_points, p_reason);

  return jsonb_build_object(
    'ok', true,
    'message', jsonb_build_object(
      'id', v_msg.id,
      'nickname', case when v_msg.state = 'hidden' then null
                       else (select nickname from public.profiles where id = p_user_id) end,
      'shown_body', v_msg.shown_body,
      'state', v_msg.state,
      'created_at', v_msg.created_at),
    'points_total', (v_pen->>'points_total')::integer,
    'violations', v_pen->'violations',
    'warning', coalesce((v_pen->>'warning')::boolean, false),
    'sanction', v_pen->'sanction');
end;
$$;

-- 고치기: 문 앞 확인만 chat_gate()로 바꿔요(슬로우 모드는 새 글에만). 나머지는 DB 변경 23번과 같아요.
create or replace function public.edit_chat(
  p_message_id   bigint,
  p_user_id      uuid,
  p_body         text,
  p_shown_body   text,
  p_state        text,
  p_rule_hits    text[],
  p_model_scores jsonb,
  p_judge_ms     integer,
  p_points       integer,
  p_reason       text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg   public.chat_messages%rowtype;
  v_nest  public.nests%rowtype;
  v_gate  jsonb;
  v_pen   jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('kiwoot-chat:' || p_user_id::text, 0));

  select * into v_msg from public.chat_messages where id = p_message_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_message');
  end if;
  if v_msg.user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'code', 'not_owner');
  end if;
  select * into v_nest from public.nests where id = v_msg.nest_id;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if v_msg.deleted_at is not null then
    return jsonb_build_object('ok', false, 'code', 'deleted');
  end if;
  if v_msg.state <> 'shown' then
    return jsonb_build_object('ok', false, 'code', 'not_editable');
  end if;
  if v_msg.body = p_body then
    return jsonb_build_object('ok', false, 'code', 'same');
  end if;

  v_gate := public.chat_gate(p_user_id, v_msg.nest_id, false);
  if v_gate is not null then
    return v_gate;
  end if;
  if v_msg.edited_at > now() - interval '1 second'
     or exists (select 1 from public.chat_messages
                 where user_id = p_user_id and created_at > now() - interval '1 second') then
    return jsonb_build_object('ok', false, 'code', 'too_fast');
  end if;

  if p_state = 'blocked' then
    insert into public.chat_message_edits (message_id, body, shown_body, state, rule_hits)
    values (v_msg.id, p_body, null, 'blocked', coalesce(p_rule_hits, '{}'));
    -- 레드라인을 알아보게 걸린 규칙을 잠깐 붙여 판정하고 되돌려요(글은 그대로)
    update public.chat_messages set rule_hits = rule_hits || coalesce(p_rule_hits, '{}') where id = v_msg.id;
    v_pen := public.add_penalty(p_user_id, v_msg.nest_id, v_msg.id, p_points, p_reason);
    update public.chat_messages set rule_hits = v_msg.rule_hits where id = v_msg.id;
    return jsonb_build_object('ok', false, 'code', 'blocked', 'sanction', v_pen->'sanction',
                              'warning', coalesce((v_pen->>'warning')::boolean, false));
  end if;

  insert into public.chat_message_edits (message_id, body, shown_body, state, rule_hits)
  values (v_msg.id, v_msg.body, v_msg.shown_body, v_msg.state, v_msg.rule_hits);

  update public.chat_messages
     set body = p_body,
         shown_body = case when p_state = 'hidden' then null else p_shown_body end,
         state = p_state,
         rule_hits = coalesce(p_rule_hits, '{}'),
         model_scores = p_model_scores,
         judge_ms = p_judge_ms,
         edited_at = now()
   where id = v_msg.id
  returning * into v_msg;

  v_pen := public.add_penalty(p_user_id, v_msg.nest_id, v_msg.id, p_points, p_reason);

  return jsonb_build_object(
    'ok', true,
    'message', jsonb_build_object(
      'id', v_msg.id,
      'nickname', case when v_msg.state = 'hidden' then null
                       else (select nickname from public.profiles where id = p_user_id) end,
      'shown_body', v_msg.shown_body,
      'state', v_msg.state,
      'created_at', v_msg.created_at,
      'edited_at', v_msg.edited_at),
    'warning', coalesce((v_pen->>'warning')::boolean, false),
    'sanction', v_pen->'sanction');
end;
$$;

-- ── 6 신고 누적 채팅 금지: 이미 걸린 조치를 새 종류로 봐요 ───────────────────
-- 12/7 규칙(한 채팅에 3명 → 그 둥지 5분, 벌점 없음)은 그대로예요. 노션 4절의 위반 횟수에 넣지 않아요.
create or replace function public.mute_by_reports(p_message_id bigint)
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
                and (kind in ('week', 'suspend', 'ban') or nest_id = v_msg.nest_id)) then
    return null;
  end if;

  insert into public.sanctions (user_id, nest_id, kind, minutes, ends_at, reason, report_message_id)
  values (v_msg.user_id, v_msg.nest_id, 'mute', 5, now() + interval '5 minutes', '신고 누적 3건', p_message_id)
  returning * into v_s;

  begin
    perform realtime.send(jsonb_build_object('kind', 'mute', 'minutes', 5), 'sanction', 'nest:' || v_msg.nest_id, true);
  exception when others then
    null;
  end;
  return jsonb_build_object('kind', v_s.kind, 'minutes', v_s.minutes, 'ends_at', v_s.ends_at);
end;
$$;

-- ── 7 둥지를 닫으면: 얼림 · 슬로우 모드 · 그 둥지 조치(채팅 정지 · 채팅 금지)를 끝내요 ─────────
create or replace function public.close_nest(p_nest_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.nests set closed_at = now() where id = p_nest_id and closed_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_open');
  end if;
  update public.nest_freezes set ends_at = now() where nest_id = p_nest_id and ends_at > now();
  update public.nest_slowmodes set ends_at = now() where nest_id = p_nest_id and ends_at > now();
  update public.sanctions set ends_at = now()
   where nest_id = p_nest_id and kind in ('stop', 'mute') and ends_at > now();
  return jsonb_build_object('ok', true);
end;
$$;

-- ── 8 이의제기: 받아들이면 그 위반 기록을 지우고 다시 세요 ──────────────────
create or replace function public.review_appeal(p_sanction_id bigint, p_decision text)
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
       set appeal_state = 'accepted', ends_at = least(ends_at, now()),
           review_state = case when review_state = 'pending' then 'released' else review_state end
     where id = p_sanction_id;
    if v_s.penalty_id is not null then
      delete from public.penalties where id = v_s.penalty_id;
      get diagnostics v_n = row_count;
    elsif v_s.report_message_id is null then
      -- 41번 전에 건 조치: 예전처럼 그 사람 · 그 둥지의 벌점 줄
      delete from public.penalties where user_id = v_s.user_id and nest_id = v_s.nest_id;
      get diagnostics v_n = row_count;
    end if;
  else
    update public.sanctions set appeal_state = 'rejected' where id = p_sanction_id;
  end if;
  return jsonb_build_object('ok', true, 'removed_penalties', v_n);
end;
$$;

-- ── 9 운영자: 임시 이용 정지 검토 ─────────────────────────────────────
-- 목록: 검토를 기다리는 임시 이용 정지와 최근 위반 다섯 줄(원문은 이 화면에만).
create function public.operator_suspensions()
returns table (
  id bigint, nest_id bigint, nickname text, starts_at timestamptz, reason text,
  appeal_state text, appeal_text text, violations integer, messages jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.nest_id, p.nickname, s.starts_at, s.reason, s.appeal_state, s.appeal_text,
         (select count(*)::integer from public.penalties pe
           where pe.user_id = s.user_id and pe.points > 0
             and pe.created_at > now() - make_interval(days =>
                   greatest(coalesce((public.keeper_setting('window_days', '90') #>> '{}')::integer, 90), 1))),
         coalesce((
           select jsonb_agg(jsonb_build_object('body', x.body, 'reason', x.reason, 'hits', x.rule_hits,
                                               'created_at', x.created_at)
                            order by x.created_at desc)
             from (
               select m.body, pe.reason, m.rule_hits, pe.created_at
                 from public.penalties pe
                 left join public.chat_messages m on m.id = pe.message_id
                where pe.user_id = s.user_id
                order by pe.created_at desc
                limit 5
             ) x
         ), '[]'::jsonb)
    from public.sanctions s
    join public.profiles p on p.id = s.user_id
   where s.kind = 'suspend' and s.review_state = 'pending' and s.ends_at > now()
   order by s.starts_at desc;
$$;
revoke execute on function public.operator_suspensions() from public, anon, authenticated;
grant execute on function public.operator_suspensions() to service_role;

-- 정하기: 'ban'이면 영구 이용 정지로, 'release'면 풀어 줘요(위반 기록은 그대로).
create function public.review_suspension(p_sanction_id bigint, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.sanctions%rowtype;
begin
  if p_decision not in ('ban', 'release') then
    return jsonb_build_object('ok', false, 'code', 'bad_decision');
  end if;
  select * into v_s from public.sanctions where id = p_sanction_id for update;
  if not found or v_s.kind <> 'suspend' then
    return jsonb_build_object('ok', false, 'code', 'no_sanction');
  end if;
  if v_s.review_state is distinct from 'pending' or v_s.ends_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'not_pending');
  end if;
  if p_decision = 'ban' then
    update public.sanctions set kind = 'ban', review_state = 'banned', reason = v_s.reason || ' → 영구 이용 정지'
     where id = p_sanction_id;
  else
    update public.sanctions set review_state = 'released', ends_at = now() where id = p_sanction_id;
  end if;
  return jsonb_build_object('ok', true, 'nest_id', v_s.nest_id);
end;
$$;
revoke execute on function public.review_suspension(bigint, text) from public, anon, authenticated;
grant execute on function public.review_suspension(bigint, text) to service_role;

-- ── 10 과열: 슬로우 모드 → 얼리기 1분 → 2분 ───────────────────────────────
-- 얼리기 시간은 한 시간(설정) 안의 몇 번째인지로 정해요: 첫 번째 1분, 그 뒤 2분(설정 freeze_minutes의 마지막 값까지).
-- 운영자가 손으로 얼릴 때도 같은 함수예요.
create or replace function public.freeze_nest(p_nest_id bigint, p_reasons text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_opened  timestamptz;
  v_count   integer;
  v_steps   jsonb := public.keeper_setting('freeze_minutes', '[1, 2]');
  v_window  integer := greatest(coalesce((public.keeper_setting('refreeze_minutes', '60') #>> '{}')::integer, 60), 1);
  v_minutes integer;
  v_row     public.nest_freezes%rowtype;
begin
  if jsonb_typeof(v_steps) <> 'array' or jsonb_array_length(v_steps) = 0 then
    v_steps := '[1, 2]';
  end if;
  select opened_at into v_opened from public.nests where id = p_nest_id;
  select count(*) into v_count from public.nest_freezes
   where nest_id = p_nest_id
     and starts_at > greatest(now() - make_interval(mins => v_window), coalesce(v_opened, now() - make_interval(mins => v_window)));
  v_minutes := least(greatest((v_steps ->> least(v_count, jsonb_array_length(v_steps) - 1))::integer, 1), 3);
  insert into public.nest_freezes (nest_id, minutes, ends_at, reasons)
  values (p_nest_id, v_minutes, now() + make_interval(mins => v_minutes), coalesce(p_reasons, '{}'))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'minutes', v_row.minutes, 'ends_at', v_row.ends_at);
end;
$$;

-- 슬로우 모드 걸기(내부용 · 운영자). 이미 걸려 있으면 그대로 둬요.
create function public.slow_nest(p_nest_id bigint, p_reasons text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row     public.nest_slowmodes%rowtype;
  v_seconds integer := least(greatest(coalesce((public.keeper_setting('slow_seconds', '4') #>> '{}')::integer, 4), 1), 60);
  v_minutes integer := greatest(coalesce((public.keeper_setting('slow_minutes', '5') #>> '{}')::integer, 5), 1);
begin
  select * into v_row from public.nest_slowmodes
   where nest_id = p_nest_id and ends_at > now() order by ends_at desc limit 1;
  if found then
    return jsonb_build_object('id', v_row.id, 'seconds', v_row.seconds, 'ends_at', v_row.ends_at, 'already', true);
  end if;
  insert into public.nest_slowmodes (nest_id, seconds, ends_at, reasons)
  values (p_nest_id, v_seconds, now() + make_interval(mins => v_minutes), coalesce(p_reasons, '{}'))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'seconds', v_row.seconds, 'ends_at', v_row.ends_at, 'already', false);
end;
$$;
revoke execute on function public.slow_nest(bigint, text[]) from public, anon, authenticated;
grant execute on function public.slow_nest(bigint, text[]) to service_role;

-- 10초마다(Cron, DB 변경 10번) 열린 둥지를 봐요. 조건 셋 가운데 둘 이상이면 과열이에요(노션 5절).
--   1 speed_3x: 최근 1분 글이 10건 이상이고, 직전 10분의 1분 평균의 3배(설정) 이상
--   2 hidden_15pct: 최근 1분에 가린 채팅 · 전송 차단이 2건 이상이고 15%(설정) 이상
--   3 reports_5m: 최근 5분에 신고한 사람이 5명(설정) 이상
-- 과열이면: 한 시간 안에 슬로우 모드 · 얼리기가 없었으면 슬로우 모드, 있었으면 얼리기(1분 → 2분).
-- 슬로우 모드를 건 뒤 1분은 지켜봐요(걸자마자 바로 얼리지 않게). 얼린 동안은 건너뛰어요.
create or replace function public.check_auto_freeze()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nest      record;
  v_recent    integer;
  v_before    integer;
  v_hidden    integer;
  v_reporters integer;
  v_reasons   text[];
  v_freeze    jsonb;
  v_slow      jsonb;
  v_slow_at   timestamptz;
  v_window    integer := greatest(coalesce((public.keeper_setting('refreeze_minutes', '60') #>> '{}')::integer, 60), 1);
  v_times     numeric := greatest(coalesce((public.keeper_setting('speed_times', '3') #>> '{}')::numeric, 3), 1);
  v_ratio     numeric := coalesce((public.keeper_setting('hidden_ratio', '0.15') #>> '{}')::numeric, 0.15);
  v_reports   integer := greatest(coalesce((public.keeper_setting('report_users_5m', '5') #>> '{}')::integer, 5), 1);
  v_count     integer := 0;
  v_since     timestamptz;
begin
  for v_nest in
    select n.id, n.opened_at from public.nests n
     where n.closed_at is null and n.closes_at > now()
       and not exists (select 1 from public.nest_freezes f where f.nest_id = n.id and f.ends_at > now())
  loop
    select count(*),
           count(*) filter (where state in ('hidden', 'blocked'))
      into v_recent, v_hidden
      from public.chat_messages
     where nest_id = v_nest.id and created_at > now() - interval '1 minute';

    select count(distinct user_id) into v_reporters from public.chat_reports
     where nest_id = v_nest.id and created_at > now() - interval '5 minutes';

    continue when v_recent < 5 and v_reporters < v_reports;

    v_reasons := '{}';
    if v_recent >= 10 then
      select count(*) into v_before from public.chat_messages
       where nest_id = v_nest.id
         and created_at > now() - interval '11 minutes'
         and created_at <= now() - interval '1 minute';
      if v_recent >= v_times * (v_before / 10.0) then
        v_reasons := array_append(v_reasons, 'speed_3x');
      end if;
    end if;
    if v_recent >= 5 and v_hidden >= 2 and v_hidden::numeric / v_recent >= v_ratio then
      v_reasons := array_append(v_reasons, 'hidden_15pct');
    end if;
    if v_reporters >= v_reports then
      v_reasons := array_append(v_reasons, 'reports_5m');
    end if;

    continue when coalesce(array_length(v_reasons, 1), 0) < 2;

    v_since := greatest(now() - make_interval(mins => v_window), coalesce(v_nest.opened_at, now() - make_interval(mins => v_window)));
    select max(starts_at) into v_slow_at from public.nest_slowmodes
     where nest_id = v_nest.id and starts_at > v_since;

    if v_slow_at is null
       and not exists (select 1 from public.nest_freezes where nest_id = v_nest.id and starts_at > v_since) then
      -- 첫 과열: 슬로우 모드
      v_slow := public.slow_nest(v_nest.id, v_reasons);
      begin
        perform realtime.send(
          jsonb_build_object('endsAt', v_slow->>'ends_at', 'seconds', (v_slow->>'seconds')::integer,
                             'reasons', to_jsonb(v_reasons), 'auto', true),
          'slow', 'nest:' || v_nest.id, true);
      exception when others then
        null;
      end;
      v_count := v_count + 1;
    elsif v_slow_at is null or v_slow_at <= now() - interval '1 minute' then
      -- 슬로우 모드로도 식지 않았거나, 한 시간 안에 다시 과열: 얼리기
      v_freeze := public.freeze_nest(v_nest.id, v_reasons);
      begin
        perform realtime.send(
          jsonb_build_object('endsAt', v_freeze->>'ends_at', 'minutes', (v_freeze->>'minutes')::integer,
                             'reasons', to_jsonb(v_reasons), 'auto', true),
          'freeze', 'nest:' || v_nest.id, true);
      exception when others then
        null;
      end;
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- ── 11 남이 받은 조치 안내 줄: 모든 둥지 조치도 그 둥지에서 받은 것이면 보여요(모양 같음) ──
-- 41번 전 함수와 같고, 이의제기로 풀린 조치와 운영자가 풀어 준 임시 정지는 빼요.
create or replace function public.nest_sanction_notes(p_nest_id bigint, p_limit integer default 30)
returns table (id bigint, kind text, minutes integer, starts_at timestamptz, by_reports boolean, hits text[], mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.kind, s.minutes, s.starts_at,
         s.report_message_id is not null,
         coalesce(case when s.report_message_id is null then (
           select m.rule_hits
             from public.penalties pe
             join public.chat_messages m on m.id = pe.message_id
            where pe.id = s.penalty_id
               or (s.penalty_id is null and pe.user_id = s.user_id and pe.nest_id = s.nest_id and pe.created_at <= s.starts_at)
            order by pe.created_at desc, pe.id desc
            limit 1) end, '{}'::text[]),
         coalesce(s.user_id = auth.uid(), false)
    from public.sanctions s
    join public.nests n on n.id = s.nest_id
   where s.nest_id = p_nest_id
     and n.closed_at is null and n.closes_at > now()
     and s.appeal_state <> 'accepted'
     and s.review_state is distinct from 'released'
   order by s.starts_at desc, s.id desc
   limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

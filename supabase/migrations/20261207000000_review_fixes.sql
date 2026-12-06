-- 12/6 전체 검토에서 찾은 DB 문제 고치기 (가지 nest/review-fixes)
--
-- 고치는 것
--   1 서버(service_role)가 채팅 테이블의 판정 칸을 읽게: '이유 보기'와 운영자 '판정 현황'이 늘 실패하던 것. 원문(body)은 주지 않아요
--   2 채팅창 자동 얼리기 기준: 서로 다른 평범한 글 5개가 1분 안에 와도 얼던 것. 신고는 사람 수로 세요
--   3 벌점·조치: 12점을 넘긴 뒤 다른 둥지에서 다시 안 걸리던 것, 늦은 판정이 조치를 따지지 않던 것,
--     동시에 보낸 두 글이 1초 제한·벌점 합을 같이 통과하던 것
--   4 닉네임: 투표가 판정 없이 프로필을 만들던 길과 닉네임 직접 고치기 권한을 막고, 길이를 묶어요
--   5 이유 보기: 운영자가 신고를 보고 가린 글에 'operator:report' 표시를 남겨요(모델 판정으로 잘못 보이던 것)
--   6 운영자: 다시 열면 연 시각을 지금으로, 닫으면 그 둥지의 얼림·채팅 정지를 끝내요, 분류 전 발언은 열지 않아요,
--     발언 목록에 분류 여부·전송 차단을 뺀 채팅 수·더 보기
--   7 피그마 06: 채팅 줄마다 모이 수·모이 배지·내 글 표시, 모이를 주면 채널로 알림, 둥지 참여 인원, 이의제기 사유(06-4)
--   8 투표: 둥지의 '확인 중' 표를 한 번에 정하기(시연에서 관객 표가 한꺼번에 묶일 때)
--   9 화면과 서버가 쓰지 않는 기본 권한(TRUNCATE·TRIGGER·REFERENCES) 거두기
--
-- 숫자는 가안이에요: 얼리기 기준(분당 10건 · 같은 문장 3번 · 가린 채팅 2건 · 신고한 사람 5명), 모이 배지(최근 30일 10개).
-- 지우는 SQL 없어요: drop · truncate · 조건 없는 delete가 없어요.
-- 함수는 같은 모양이면 create or replace로 고치고, 돌려주는 칸이 바뀌면 새 이름으로 만들어요(옛 함수는 그대로 둬요).
-- 권한을 거두는 revoke가 있어요(아래 4 · 9).

-- ── 1 서버의 채팅 판정 칸 읽기 ─────────────────────────────────────
-- explainChat()(이유 보기)과 운영자 '판정 현황'이 읽는 칸만 줘요. 원문(body)·보이는 글(shown_body)은 주지 않아요.
grant select (id, nest_id, state, rule_hits, judge_ms, created_at) on table public.chat_messages to service_role;

-- ── 9 쓰지 않는 기본 권한 거두기 ───────────────────────────────────
revoke truncate, trigger, references on table
  public.chat_messages, public.penalties, public.sanctions, public.nest_freezes,
  public.chat_reports, public.chat_feeds, public.votes, public.profiles
  from anon, authenticated;

-- ── 4 닉네임 ─────────────────────────────────────────────────────
-- 닉네임은 서버가 둥지 지킴이 규칙으로 본 뒤에만 프로필이 돼요. 화면이 DB의 닉네임을 직접 고치지 못해요.
revoke update (nickname) on table public.profiles from authenticated;
alter table public.profiles
  add constraint profiles_nickname_length check (char_length(nickname) between 1 and 20);

-- 서버 함수만 불러요. p_nickname이 비면 있는 프로필만 알려 주고 만들지 않아요.
-- 돌려주는 값: {ok, exists, created, nickname}
create function public.prepare_profile(p_user_id uuid, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick text;
begin
  select nickname into v_nick from public.profiles where id = p_user_id;
  if found then
    return jsonb_build_object('ok', true, 'exists', true, 'created', false, 'nickname', v_nick);
  end if;
  if nullif(btrim(p_nickname), '') is null then
    return jsonb_build_object('ok', true, 'exists', false, 'created', false, 'nickname', null);
  end if;
  perform public.ensure_profile(p_user_id, p_nickname);
  select nickname into v_nick from public.profiles where id = p_user_id;
  return jsonb_build_object('ok', true, 'exists', true, 'created', true, 'nickname', v_nick);
end;
$$;
revoke execute on function public.prepare_profile(uuid, text) from public, anon, authenticated;
grant execute on function public.prepare_profile(uuid, text) to service_role;

-- 투표하기: 브라우저가 보낸 닉네임으로 프로필을 만들지 않아요(p_nickname은 받기만 하고 쓰지 않아요).
-- 화면은 투표 전에 서버 함수(prepareProfile)로 닉네임을 보고 프로필을 만들어요.
-- 그 밖에는 20261206160000_vote_checks.sql의 cast_vote()와 같아요.
create or replace function public.cast_vote(p_nest_id bigint, p_stock_id text, p_direction text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_nest     public.nests%rowtype;
  v_mine     text;
  v_inserted boolean;
  v_reasons  text[];
  v_count    jsonb;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  if p_direction not in ('up', 'down') then
    return jsonb_build_object('ok', false, 'code', 'bad_direction');
  end if;
  select * into v_nest from public.nests where id = p_nest_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if not exists (select 1 from public.nest_signals where nest_id = p_nest_id and stock_id = p_stock_id) then
    return jsonb_build_object('ok', false, 'code', 'no_stock');
  end if;

  -- 프로필이 아직 없으면 정해 둔 이름('둥지새')으로 만들어요. 브라우저가 보낸 이름은 쓰지 않아요.
  perform public.ensure_profile(v_user, null);

  insert into public.votes (nest_id, stock_id, user_id, direction)
  values (p_nest_id, p_stock_id, v_user, p_direction)
  on conflict (nest_id, stock_id, user_id) do nothing;
  v_inserted := found;

  if v_inserted then
    v_reasons := public.vote_signals(p_nest_id, p_stock_id, v_user, p_direction);
    if coalesce(array_length(v_reasons, 1), 0) >= 2 then
      update public.votes set check_state = 'held', check_reasons = v_reasons
       where nest_id = p_nest_id and stock_id = p_stock_id and user_id = v_user;
    elsif coalesce(array_length(v_reasons, 1), 0) = 1 then
      update public.votes set check_reasons = v_reasons
       where nest_id = p_nest_id and stock_id = p_stock_id and user_id = v_user;
    end if;
  end if;

  select direction into v_mine from public.votes
   where nest_id = p_nest_id and stock_id = p_stock_id and user_id = v_user;
  v_count := public.vote_counts(p_nest_id, p_stock_id);
  return jsonb_build_object('ok', true, 'mine', v_mine,
                            'up', v_count->'up', 'down', v_count->'down', 'held', v_count->'held');
end;
$$;

-- ── 3 벌점과 조치 ────────────────────────────────────────────────
-- 벌점 한 줄을 넣고 조치를 정해요(내부용). post_chat()과 늦은 판정(hide_chat_late)이 같이 써요.
--   누적 3 · 6 · 9점을 넘는 순간 채팅 금지 5 · 10 · 30분
--   누적 12점 이상이면 그 둥지에서 채팅 정지(둥지가 닫힐 때까지). 12점을 넘긴 뒤에도 둥지마다 걸려요
-- 돌려주는 값: {points_total, sanction: null 또는 {kind, minutes, ends_at, reason}}
create function public.add_penalty(p_user_id uuid, p_nest_id bigint, p_message_id bigint, p_points integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before  integer;
  v_after   integer;
  v_kind    text;
  v_minutes integer;
  v_nest    public.nests%rowtype;
  v_s       public.sanctions%rowtype;
begin
  select coalesce(sum(points), 0) into v_before from public.penalties
   where user_id = p_user_id and expires_at > now();
  if coalesce(p_points, 0) <= 0 then
    return jsonb_build_object('points_total', v_before, 'sanction', null);
  end if;

  insert into public.penalties (user_id, nest_id, message_id, points, reason)
  values (p_user_id, p_nest_id, p_message_id, p_points, coalesce(p_reason, '채팅 판정'));
  v_after := v_before + p_points;

  select * into v_nest from public.nests where id = p_nest_id;
  if v_after >= 12 then
    if v_nest.closed_at is null and v_nest.closes_at > now()
       and not exists (select 1 from public.sanctions
                        where user_id = p_user_id and nest_id = p_nest_id and kind = 'stop' and ends_at > now()) then
      v_kind := 'stop';
    end if;
  elsif v_before < 9 and v_after >= 9 then
    v_kind := 'mute'; v_minutes := 30;
  elsif v_before < 6 and v_after >= 6 then
    v_kind := 'mute'; v_minutes := 10;
  elsif v_before < 3 and v_after >= 3 then
    v_kind := 'mute'; v_minutes := 5;
  end if;

  if v_kind is null then
    return jsonb_build_object('points_total', v_after, 'sanction', null);
  end if;
  insert into public.sanctions (user_id, nest_id, kind, minutes, ends_at, reason)
  values (p_user_id, p_nest_id, v_kind, v_minutes,
          case when v_kind = 'stop' then v_nest.closes_at else now() + make_interval(mins => v_minutes) end,
          '누적 벌점 ' || v_after || '점')
  returning * into v_s;
  return jsonb_build_object(
    'points_total', v_after,
    'sanction', jsonb_build_object('kind', v_s.kind, 'minutes', v_s.minutes,
                                   'ends_at', v_s.ends_at, 'reason', v_s.reason));
end;
$$;
revoke execute on function public.add_penalty(uuid, bigint, bigint, integer, text) from public, anon, authenticated;

-- 채팅 보내기(같은 모양으로 고쳐요). 바뀐 것:
--   같은 사람의 보내기를 한 줄로 세워요(동시에 보낸 두 글이 1초 제한·벌점 합을 같이 통과하지 않게)
--   벌점·조치는 add_penalty()로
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
  v_until timestamptz;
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

  -- 문 앞 확인 2: 채팅 정지 · 채팅 금지
  select max(ends_at) into v_until from public.sanctions
   where user_id = p_user_id and nest_id = p_nest_id and kind = 'stop' and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'stopped', 'ends_at', v_until);
  end if;
  select max(ends_at) into v_until from public.sanctions
   where user_id = p_user_id and kind = 'mute' and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'muted', 'ends_at', v_until);
  end if;

  -- 문 앞 확인 3: 채팅창 얼리기
  select max(ends_at) into v_until from public.nest_freezes
   where nest_id = p_nest_id and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'frozen', 'ends_at', v_until);
  end if;

  -- 문 앞 확인 4: 속도(1초에 1건, 가안)
  if exists (select 1 from public.chat_messages
              where user_id = p_user_id and created_at > now() - interval '1 second') then
    return jsonb_build_object('ok', false, 'code', 'too_fast');
  end if;

  -- 프로필은 서버가 닉네임을 본 뒤 prepare_profile()로 먼저 만들어요. 없을 때만 여기서 만들어요.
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
    'sanction', v_pen->'sanction');
end;
$$;

-- 판정이 늦게 와서 보낸 뒤에 가릴 때. 걸린 구분(p_hits, 예: 'model:abuse')을 남기고 조치도 따져요.
-- 돌려주는 값: {ok, id, nest_id, sanction}
create function public.hide_chat_late(
  p_message_id   bigint,
  p_hits         text[],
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
  v_user uuid;
  v_msg  public.chat_messages%rowtype;
  v_pen  jsonb;
begin
  select user_id into v_user from public.chat_messages where id = p_message_id;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiwoot-chat:' || v_user::text, 0));

  update public.chat_messages
     set state = 'hidden', shown_body = null, model_scores = p_model_scores, judge_ms = p_judge_ms,
         rule_hits = rule_hits || coalesce(p_hits, '{}')
   where id = p_message_id and state in ('shown', 'partly_masked')
  returning * into v_msg;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  v_pen := public.add_penalty(v_msg.user_id, v_msg.nest_id, v_msg.id, p_points,
                              coalesce(p_reason, '채팅 판정(늦게 옴)'));
  return jsonb_build_object('ok', true, 'id', v_msg.id, 'nest_id', v_msg.nest_id,
                            'sanction', v_pen->'sanction');
end;
$$;
revoke execute on function public.hide_chat_late(bigint, text[], jsonb, integer, integer, text) from public, anon, authenticated;
grant execute on function public.hide_chat_late(bigint, text[], jsonb, integer, integer, text) to service_role;

-- 옛 늦은 판정 함수도 조치를 따지게 고쳐요(웹이 hide_chat_late로 바뀌기 전에 불려도 같게).
create or replace function public.hide_chat(p_message_id bigint, p_model_scores jsonb, p_judge_ms integer, p_points integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.hide_chat_late(p_message_id, '{}', p_model_scores, p_judge_ms, p_points, p_reason);
end;
$$;

-- ── 2 채팅창 자동 얼리기 ─────────────────────────────────────────
-- 조건 4개 가운데 2개 이상이면 얼려요(가안).
--   1 글 속도: 최근 1분 글이 10건 이상이고, 직전 10분의 1분 평균의 3배 이상
--   2 가린 채팅: 최근 1분에 가린 채팅·전송 차단이 2건 이상이고 15% 이상
--   3 같은 문장: 최근 1분에 같은 문장이 3번 이상이고 20% 이상
--   4 신고: 최근 1분에 신고한 사람이 5명 이상(한 사람이 여러 글을 신고해도 1명)
-- 알림에 얼린 시간과 조건을 같이 보내요(06-2 카드).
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
  v_same      integer;
  v_reporters integer;
  v_reasons   text[];
  v_freeze    jsonb;
  v_count     integer := 0;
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

    select count(distinct user_id) into v_reporters from public.chat_reports
     where nest_id = v_nest.id and created_at > now() - interval '1 minute';

    continue when v_recent < 5 and v_reporters < 5;

    v_reasons := '{}';
    if v_recent >= 5 then
      select count(*) into v_before from public.chat_messages
       where nest_id = v_nest.id
         and created_at > now() - interval '11 minutes'
         and created_at <= now() - interval '1 minute';

      select coalesce(max(c), 0) into v_same from (
        select count(*) as c from public.chat_messages
         where nest_id = v_nest.id and created_at > now() - interval '1 minute'
         group by lower(regexp_replace(body, '\s+', '', 'g'))
      ) t;

      if v_recent >= 10 and v_recent >= 3 * (v_before / 10.0) then
        v_reasons := array_append(v_reasons, 'speed_3x');
      end if;
      if v_hidden >= 2 and v_hidden::numeric / v_recent >= 0.15 then
        v_reasons := array_append(v_reasons, 'hidden_15pct');
      end if;
      if v_same >= 3 and v_same::numeric / v_recent >= 0.20 then
        v_reasons := array_append(v_reasons, 'same_text_20pct');
      end if;
    end if;
    if v_reporters >= 5 then
      v_reasons := array_append(v_reasons, 'reports_5');
    end if;

    if coalesce(array_length(v_reasons, 1), 0) >= 2 then
      v_freeze := public.freeze_nest(v_nest.id, v_reasons);
      begin
        perform realtime.send(
          jsonb_build_object('endsAt', v_freeze->>'ends_at', 'minutes', (v_freeze->>'minutes')::integer,
                             'reasons', to_jsonb(v_reasons), 'auto', true),
          'freeze', 'nest:' || v_nest.id, true);
      exception when others then
        null; -- 알림이 실패해도 얼림은 남아요(화면은 다시 읽을 때 맞춰요)
      end;
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- 얼리기 시간(1·2·3분)은 한 시간 안의 몇 번째인지로 정해요. 다시 연 둥지는 연 뒤부터 세요.
create or replace function public.freeze_nest(p_nest_id bigint, p_reasons text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_opened  timestamptz;
  v_count   integer;
  v_minutes integer;
  v_row     public.nest_freezes%rowtype;
begin
  select opened_at into v_opened from public.nests where id = p_nest_id;
  select count(*) into v_count from public.nest_freezes
   where nest_id = p_nest_id
     and starts_at > greatest(now() - interval '1 hour', coalesce(v_opened, now() - interval '1 hour'));
  v_minutes := least(v_count + 1, 3);
  insert into public.nest_freezes (nest_id, minutes, ends_at, reasons)
  values (p_nest_id, v_minutes, now() + make_interval(mins => v_minutes), coalesce(p_reasons, '{}'))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'minutes', v_row.minutes, 'ends_at', v_row.ends_at);
end;
$$;

-- ── 6 운영자: 둥지 열기 · 닫기 · 다시 열기 ──────────────────────────
-- 분류 전 발언(섹터가 없는 발언)은 열지 않아요. 열면 섹터·종목 없는 둥지가 04에 바로 보여요.
create or replace function public.open_nest(p_statement_id bigint, p_hours integer default 24)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stmt public.statements%rowtype;
  v_id   bigint;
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
  insert into public.nests (statement_id, opened_at, closes_at, title, one_line)
  values (p_statement_id, now(), now() + make_interval(hours => greatest(coalesce(p_hours, 24), 1)),
          coalesce(nullif(btrim(v_stmt.title), ''), '제목 없는 발언'), v_stmt.one_line)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'nest_id', v_id);
end;
$$;

-- 닫으면 그 둥지의 얼림과 채팅 정지(둥지가 닫힐 때까지 거는 조치)를 지금 끝내요. 채팅 금지는 둥지와 상관없어 그대로예요.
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
  update public.sanctions set ends_at = now()
   where nest_id = p_nest_id and kind = 'stop' and ends_at > now();
  return jsonb_build_object('ok', true);
end;
$$;

-- 다시 열기(리허설용): 연 시각도 지금으로 바꿔요(04 테두리·08 'N시간 전'·순서가 새로 연 둥지처럼 보이게).
create or replace function public.reopen_nest(p_nest_id bigint, p_hours integer default 24)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.nests
     set closed_at = null,
         opened_at = now(),
         closes_at = now() + make_interval(hours => greatest(coalesce(p_hours, 24), 1))
   where id = p_nest_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- 발언 목록(운영자용, 새 모양). operator_statements()에 더해:
--   classified(섹터가 있는지), messages는 전송 차단을 뺀 수, p_offset으로 더 보기
-- 순서: 둥지가 있는 것 → 분류된 발언 → 분류 전 발언, 각각 최근 발언 먼저
create function public.operator_statement_list(p_limit integer default 50, p_offset integer default 0)
returns table (
  statement_id bigint, source text, source_ref text, title text, published_at timestamptz, role text,
  classified boolean,
  nest_id bigint, opened_at timestamptz, closes_at timestamptz, closed_at timestamptz,
  sectors bigint, signals bigint, messages bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.source, s.source_ref, s.title, s.published_at, s.role,
         exists (select 1 from public.statement_sectors x where x.statement_id = s.id),
         n.id, n.opened_at, n.closes_at, n.closed_at,
         (select count(*) from public.nest_sectors x where x.nest_id = n.id),
         (select count(*) from public.nest_signals x where x.nest_id = n.id),
         (select count(*) from public.chat_messages x where x.nest_id = n.id and x.state <> 'blocked')
    from public.statements s
    left join public.nests n on n.statement_id = s.id
   order by (n.id is null),
            not exists (select 1 from public.statement_sectors x where x.statement_id = s.id),
            s.published_at desc, s.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
$$;
revoke execute on function public.operator_statement_list(integer, integer) from public, anon, authenticated;
grant execute on function public.operator_statement_list(integer, integer) to service_role;

-- ── 5 이유 보기: 운영자가 신고를 보고 가린 글 ───────────────────────
-- 가리기를 고르면 걸린 규칙에 'operator:report'를 더해요. 그 밖에는 20261206170000_chat_reports.sql과 같아요.
create or replace function public.review_reported_chat(p_message_id bigint, p_decision text)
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
       set state = 'hidden', shown_body = null, review_state = 'confirmed',
           rule_hits = case when 'operator:report' = any (rule_hits) then rule_hits
                            else array_append(rule_hits, 'operator:report') end
     where id = p_message_id;
    return jsonb_build_object('ok', true, 'count', v_n, 'hidden', true, 'nest_id', v_msg.nest_id);
  end if;
  return jsonb_build_object('ok', true, 'count', v_n, 'hidden', false, 'nest_id', v_msg.nest_id);
end;
$$;

-- ── 7 피그마 06: 모이 · 참여 인원 · 이의제기 사유 ────────────────────
-- 모이 주기(같은 모양으로 고쳐요): 주면 그 글의 모이 수를 채널 'nest:<id>'의 'feed'로 알려요.
create or replace function public.give_feed(p_message_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_msg    public.chat_messages%rowtype;
  v_nest   public.nests%rowtype;
  v_recent integer;
  v_feeds  integer;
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
    return jsonb_build_object('ok', false, 'code', 'hidden');
  end if;
  if exists (select 1 from public.chat_feeds where message_id = p_message_id and user_id = v_user) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select count(*) into v_recent from public.chat_feeds
   where user_id = v_user and created_at > now() - interval '1 minute';
  if v_recent >= 30 then
    return jsonb_build_object('ok', false, 'code', 'too_many');
  end if;

  insert into public.chat_feeds (message_id, nest_id, user_id)
  values (p_message_id, v_msg.nest_id, v_user)
  on conflict (message_id, user_id) do nothing;

  select count(*) into v_feeds from public.chat_feeds where message_id = p_message_id;
  begin
    perform realtime.send(jsonb_build_object('id', p_message_id, 'feeds', v_feeds),
                          'feed', 'nest:' || v_msg.nest_id, true);
  exception when others then
    null; -- 알림이 실패해도 모이는 남아요
  end;
  return jsonb_build_object('ok', true, 'already', false, 'feeds', v_feeds);
end;
$$;

-- 채팅 줄 정보(피그마 06): 글마다 모이 수, 글쓴이 모이 배지, 내 글인지.
-- 모이 배지: 글쓴이가 최근 30일에 받은 모이가 10개 이상(가안). 누가 줬는지와 글쓴이가 누구인지는 내보내지 않아요.
-- 가린 채팅·전송 차단 글은 돌려주지 않아요. 한 번에 200개까지.
create function public.chat_line_info(p_nest_id bigint, p_message_ids bigint[])
returns table (message_id bigint, feeds integer, badge boolean, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with ids as (
    select distinct x.id from unnest(p_message_ids[1:200]) as x(id)
  ),
  msgs as (
    select m.id, m.user_id
      from public.chat_messages m
      join ids on ids.id = m.id
     where m.nest_id = p_nest_id and m.state in ('shown', 'partly_masked')
  ),
  authors as (
    select a.user_id,
           (select count(*)
              from public.chat_feeds f
              join public.chat_messages m2 on m2.id = f.message_id
             where m2.user_id = a.user_id and f.created_at > now() - interval '30 days') as received
      from (select distinct user_id from msgs) a
  )
  select m.id,
         (select count(*) from public.chat_feeds f where f.message_id = m.id)::integer,
         coalesce(au.received >= 10, false),
         coalesce(m.user_id = auth.uid(), false)
    from msgs m
    left join authors au on au.user_id = m.user_id;
$$;
revoke execute on function public.chat_line_info(bigint, bigint[]) from public;
grant execute on function public.chat_line_info(bigint, bigint[]) to anon, authenticated;

-- 둥지마다 참여 인원(피그마 05·06·08·14의 참여 인원, 가안 정의):
--   people: 그 둥지에서 투표(뺀 표 제외)·채팅(전송 차단 제외)·모이 가운데 하나라도 한 사람 수
--   voters: 결과에 센 표를 낸 사람 수. 열린 둥지는 비워요(투표 전에 남의 표를 보여 주지 않아요)
create function public.nest_people(p_nest_ids bigint[])
returns table (nest_id bigint, people bigint, voters bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id,
         (select count(*) from (
            select v.user_id from public.votes v where v.nest_id = n.id and v.check_state <> 'excluded'
            union
            select m.user_id from public.chat_messages m where m.nest_id = n.id and m.state <> 'blocked'
            union
            select f.user_id from public.chat_feeds f where f.nest_id = n.id
          ) x),
         case when n.closed_at is not null or n.closes_at <= now() then
           (select count(distinct v.user_id) from public.votes v
             where v.nest_id = n.id and v.check_state in ('ok', 'cleared'))
         end
    from public.nests n
   where n.id = any (p_nest_ids);
$$;
revoke execute on function public.nest_people(bigint[]) from public;
grant execute on function public.nest_people(bigint[]) to anon, authenticated, service_role;

-- 이의제기 보내기(06-4): 사유 하나(규칙을 어긴 글이 아니에요 · 앞뒤 대화를 보면 뜻이 달라요 · 기타)와 덧붙일 말(200자, 고르기).
-- 운영자에게만 보여요(appeal_text). 그 밖에는 appeal_sanction()과 같아요.
create function public.send_appeal(p_sanction_id bigint, p_reason text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_s    public.sanctions%rowtype;
  v_text text;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  if p_reason is null or p_reason not in ('not_violation', 'context', 'other') then
    return jsonb_build_object('ok', false, 'code', 'bad_reason');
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
  v_text := case p_reason
              when 'not_violation' then '규칙을 어긴 글이 아니에요'
              when 'context' then '앞뒤 대화를 보면 뜻이 달라요'
              else '기타'
            end
            || coalesce(' · ' || nullif(left(btrim(p_note), 200), ''), '');
  update public.sanctions set appeal_state = 'requested', appeal_text = v_text where id = p_sanction_id;
  return jsonb_build_object('ok', true, 'already', false, 'appeal_state', 'requested');
end;
$$;
revoke execute on function public.send_appeal(bigint, text, text) from public, anon;
grant execute on function public.send_appeal(bigint, text, text) to authenticated;

-- 운영자: 이의제기 목록(새 모양). operator_appeals()에 사유(appeal_text)를 더해요.
create function public.operator_appeal_list()
returns table (
  id bigint, nest_id bigint, nickname text, kind text, minutes integer,
  ends_at timestamptz, reason text, appeal_text text, messages jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.nest_id, p.nickname, s.kind, s.minutes, s.ends_at, s.reason, s.appeal_text,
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
revoke execute on function public.operator_appeal_list() from public, anon, authenticated;
grant execute on function public.operator_appeal_list() to service_role;

-- ── 8 투표: 둥지의 '확인 중' 표를 한 번에 ──────────────────────────
-- 운영자가 한 둥지의 떼어 둔 표(held)를 모두 cleared(정상으로 넣기) 또는 excluded(빼기)로 정해요.
create function public.review_held_votes_nest(p_nest_id bigint, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if p_decision not in ('cleared', 'excluded') then
    return jsonb_build_object('ok', false, 'code', 'bad_decision');
  end if;
  update public.votes set check_state = p_decision
   where nest_id = p_nest_id and check_state = 'held';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'count', v_n);
end;
$$;
revoke execute on function public.review_held_votes_nest(bigint, text) from public, anon, authenticated;
grant execute on function public.review_held_votes_nest(bigint, text) to service_role;

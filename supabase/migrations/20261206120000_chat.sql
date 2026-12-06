-- 실시간 채팅과 관리·감독 (노션 개발 페이지 15절·17절, 2차 테이블 4개)
-- 채팅 한 건이 가는 길:
--   화면 → 서버 함수(로그인 확인, 둥지 지킴이 판정) → post_chat() 하나가 문 앞 확인·저장·벌점·조치를 한 번에
--   → 가린 뒤의 글만 Broadcast 채널 'nest:<둥지 id>'로 내보냄
-- 화면은 chat_messages를 직접 읽거나 쓰지 못해요. 지난 글은 recent_chat()으로 가린 뒤 글만 받아요.
-- 숫자(벌점 1·3·5, 누적 3·6·9·12, 5·10·30분, 얼리기 1·2·3분, 1초에 1건)는 12/5 결정과 17절의 가안이에요.
-- 지우는 SQL 없어요.

-- ── 테이블 ───────────────────────────────────────────────────

create table public.chat_messages (
  id            bigint generated always as identity primary key,
  nest_id       bigint      not null references public.nests (id) on delete cascade,
  user_id       uuid        not null references public.profiles (id) on delete cascade,
  body          text        not null check (char_length(body) between 1 and 500),  -- 원문(서버와 운영자만)
  shown_body    text,                                    -- 가린 뒤 보이는 글. 가린 채팅·전송 차단은 비움
  state         text        not null check (state in ('shown', 'partly_masked', 'hidden', 'blocked')),
  rule_hits     text[]      not null default '{}',       -- 걸린 규칙 이름
  model_scores  jsonb,                                   -- 분류 모델의 구분별 점수
  judge_ms      integer,                                 -- 판정에 걸린 시간
  is_scripted   boolean     not null default false,      -- 시연용 대본 글
  review_state  text        not null default 'none' check (review_state in ('none', 'pending', 'confirmed', 'overturned')),
  created_at    timestamptz not null default now()
);
create index chat_messages_nest_id_id_idx on public.chat_messages (nest_id, id desc);
create index chat_messages_user_id_created_at_idx on public.chat_messages (user_id, created_at desc);
comment on table public.chat_messages is '채팅 글. 화면은 직접 읽지 않고 recent_chat()으로 가린 뒤 글만 받아요';

create table public.penalties (
  id          bigint generated always as identity primary key,
  user_id     uuid        not null references public.profiles (id) on delete cascade,
  nest_id     bigint      not null references public.nests (id) on delete cascade,
  message_id  bigint      references public.chat_messages (id) on delete set null,
  points      integer     not null check (points in (1, 3, 5)),
  reason      text        not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days'
);
create index penalties_user_id_idx on public.penalties (user_id, expires_at);
create index penalties_nest_id_idx on public.penalties (nest_id);
create index penalties_message_id_idx on public.penalties (message_id);
comment on table public.penalties is '벌점(가벼움 1, 보통 3, 무거움 5. 30일 뒤 사라짐, 가안)';

create table public.sanctions (
  id            bigint generated always as identity primary key,
  user_id       uuid        not null references public.profiles (id) on delete cascade,
  nest_id       bigint      not null references public.nests (id) on delete cascade,
  kind          text        not null check (kind in ('mute', 'stop')),  -- 채팅 금지 · 채팅 정지
  minutes       integer     check (minutes in (5, 10, 30)),            -- 채팅 정지는 비움(둥지가 닫힐 때까지)
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz not null,
  reason        text        not null,
  appeal_state  text        not null default 'none' check (appeal_state in ('none', 'requested', 'accepted', 'rejected')),
  appeal_text   text
);
create index sanctions_user_id_idx on public.sanctions (user_id, ends_at);
create index sanctions_nest_id_idx on public.sanctions (nest_id);
comment on table public.sanctions is '채팅 금지(mute)와 채팅 정지(stop)';

create table public.nest_freezes (
  id         bigint generated always as identity primary key,
  nest_id    bigint      not null references public.nests (id) on delete cascade,
  minutes    integer     not null check (minutes in (1, 2, 3)),
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz not null,
  reasons    text[]      not null default '{}'
);
create index nest_freezes_nest_id_idx on public.nest_freezes (nest_id, ends_at);
comment on table public.nest_freezes is '채팅창 얼리기(한 시간 안에 첫 번째 1분, 두 번째 2분, 세 번째부터 3분)';

-- ── 권한 ─────────────────────────────────────────────────────

alter table public.chat_messages enable row level security;
alter table public.penalties     enable row level security;
alter table public.sanctions     enable row level security;
alter table public.nest_freezes  enable row level security;

-- chat_messages: 정책 없음(화면은 못 읽어요). 서버 함수와 아래 DB 함수만 다뤄요.
create policy "본인만 읽기" on public.penalties for select to authenticated using (user_id = (select auth.uid()));
create policy "본인만 읽기" on public.sanctions for select to authenticated using (user_id = (select auth.uid()));
create policy "누구나 읽기" on public.nest_freezes for select to anon, authenticated using (true);

grant select on table public.penalties, public.sanctions to authenticated;
grant select on table public.nest_freezes to anon, authenticated;

-- ── 채팅 보내기: 문 앞 확인 → 저장 → 벌점 → 조치를 한 번에 ─────────────
-- 서버 함수만 불러요(비밀 키). 판정은 서버가 해서 넘겨요.
-- 돌려주는 값: {ok:false, code, ends_at?} 또는 {ok:true, message:{...}, points_total, sanction?}

create function public.post_chat(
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
  v_nest        public.nests%rowtype;
  v_until       timestamptz;
  v_nickname    text;
  v_msg         public.chat_messages%rowtype;
  v_before      integer;
  v_after       integer;
  v_kind        text;
  v_minutes     integer;
  v_sanction    public.sanctions%rowtype;
begin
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

  -- 처음 보내는 사람은 프로필을 만들어요. 닉네임이 겹치면 숫자를 붙여요.
  if not exists (select 1 from public.profiles where id = p_user_id) then
    v_nickname := left(coalesce(nullif(btrim(p_nickname), ''), '둥지새'), 12);
    if exists (select 1 from public.profiles where nickname = v_nickname) then
      v_nickname := v_nickname || '#' || lpad((floor(random() * 10000))::int::text, 4, '0');
    end if;
    insert into public.profiles (id, nickname) values (p_user_id, v_nickname)
    on conflict (id) do nothing;
  end if;

  insert into public.chat_messages (nest_id, user_id, body, shown_body, state, rule_hits, model_scores, judge_ms)
  values (p_nest_id, p_user_id, p_body,
          case when p_state in ('hidden', 'blocked') then null else p_shown_body end,
          p_state, coalesce(p_rule_hits, '{}'), p_model_scores, p_judge_ms)
  returning * into v_msg;

  -- 벌점과 조치: 누적 3·6·9점에 채팅 금지 5·10·30분, 12점에 채팅 정지(둥지가 닫힐 때까지)
  select coalesce(sum(points), 0) into v_before from public.penalties
   where user_id = p_user_id and expires_at > now();
  v_after := v_before;

  if coalesce(p_points, 0) > 0 then
    insert into public.penalties (user_id, nest_id, message_id, points, reason)
    values (p_user_id, p_nest_id, v_msg.id, p_points, coalesce(p_reason, '채팅 판정'));
    v_after := v_before + p_points;

    if v_before < 12 and v_after >= 12 then
      v_kind := 'stop'; v_minutes := null;
    elsif v_before < 9 and v_after >= 9 then
      v_kind := 'mute'; v_minutes := 30;
    elsif v_before < 6 and v_after >= 6 then
      v_kind := 'mute'; v_minutes := 10;
    elsif v_before < 3 and v_after >= 3 then
      v_kind := 'mute'; v_minutes := 5;
    end if;

    if v_kind is not null then
      insert into public.sanctions (user_id, nest_id, kind, minutes, ends_at, reason)
      values (p_user_id, p_nest_id, v_kind, v_minutes,
              case when v_kind = 'stop' then v_nest.closes_at else now() + make_interval(mins => v_minutes) end,
              '누적 벌점 ' || v_after || '점')
      returning * into v_sanction;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'message', jsonb_build_object(
      'id', v_msg.id,
      'nickname', case when v_msg.state = 'hidden' then null
                       else (select nickname from public.profiles where id = p_user_id) end,
      'shown_body', v_msg.shown_body,
      'state', v_msg.state,
      'created_at', v_msg.created_at),
    'points_total', v_after,
    'sanction', case when v_kind is null then null
                     else jsonb_build_object('kind', v_sanction.kind, 'minutes', v_sanction.minutes,
                                             'ends_at', v_sanction.ends_at, 'reason', v_sanction.reason) end);
end;
$$;

-- 판정이 늦게 와서 보낸 뒤에 가릴 때(17절: 0.3초 안에 안 오면 먼저 보내고 나중에 가려요)
create function public.hide_chat(p_message_id bigint, p_model_scores jsonb, p_judge_ms integer, p_points integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg public.chat_messages%rowtype;
begin
  update public.chat_messages
     set state = 'hidden', shown_body = null, model_scores = p_model_scores, judge_ms = p_judge_ms
   where id = p_message_id and state in ('shown', 'partly_masked')
  returning * into v_msg;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_points, 0) > 0 then
    insert into public.penalties (user_id, nest_id, message_id, points, reason)
    values (v_msg.user_id, v_msg.nest_id, v_msg.id, p_points, coalesce(p_reason, '채팅 판정(늦게 옴)'));
  end if;
  return jsonb_build_object('ok', true, 'id', v_msg.id, 'nest_id', v_msg.nest_id);
end;
$$;

-- 판정 점수만 나중에 적을 때(가리지 않음)
create function public.record_chat_scores(p_message_id bigint, p_model_scores jsonb, p_judge_ms integer)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.chat_messages set model_scores = p_model_scores, judge_ms = p_judge_ms where id = p_message_id;
$$;

-- 채팅창 얼리기: 한 시간 안에 몇 번째인지 세어 1분·2분·3분
create function public.freeze_nest(p_nest_id bigint, p_reasons text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count   integer;
  v_minutes integer;
  v_row     public.nest_freezes%rowtype;
begin
  select count(*) into v_count from public.nest_freezes
   where nest_id = p_nest_id and starts_at > now() - interval '1 hour';
  v_minutes := least(v_count + 1, 3);
  insert into public.nest_freezes (nest_id, minutes, ends_at, reasons)
  values (p_nest_id, v_minutes, now() + make_interval(mins => v_minutes), coalesce(p_reasons, '{}'))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'minutes', v_row.minutes, 'ends_at', v_row.ends_at);
end;
$$;

-- 지난 글 읽기: 가린 뒤 글만. 전송 차단은 빼고, 가린 채팅은 닉네임 자리를 비워요(화면이 '가린 이용자'로 보여요).
create function public.recent_chat(p_nest_id bigint, p_before_id bigint default null, p_limit integer default 50)
returns table (id bigint, nickname text, shown_body text, state text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id,
         case when m.state = 'hidden' then null else p.nickname end,
         m.shown_body,
         m.state,
         m.created_at
    from public.chat_messages m
    join public.profiles p on p.id = m.user_id
   where m.nest_id = p_nest_id
     and m.state <> 'blocked'
     and (p_before_id is null or m.id < p_before_id)
   order by m.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke execute on function public.post_chat(bigint, uuid, text, text, text, text, text[], jsonb, integer, integer, text) from public, anon, authenticated;
revoke execute on function public.hide_chat(bigint, jsonb, integer, integer, text) from public, anon, authenticated;
revoke execute on function public.record_chat_scores(bigint, jsonb, integer) from public, anon, authenticated;
revoke execute on function public.freeze_nest(bigint, text[]) from public, anon, authenticated;
grant execute on function public.post_chat(bigint, uuid, text, text, text, text, text[], jsonb, integer, integer, text) to service_role;
grant execute on function public.hide_chat(bigint, jsonb, integer, integer, text) to service_role;
grant execute on function public.record_chat_scores(bigint, jsonb, integer) to service_role;
grant execute on function public.freeze_nest(bigint, text[]) to service_role;

revoke execute on function public.recent_chat(bigint, bigint, integer) from public;
grant execute on function public.recent_chat(bigint, bigint, integer) to anon, authenticated, service_role;

-- ── 실시간 채널: 'nest:<id>'는 받기만 돼요. 보내기는 서버(비밀 키)만 ─────────
-- 비공개 채널(private)이라 아래 정책이 있어야 받을 수 있어요. 보내기 정책은 두지 않아요.
create policy "둥지 채널 받기" on realtime.messages
  for select to anon, authenticated
  using (realtime.topic() like 'nest:%' and extension = 'broadcast');

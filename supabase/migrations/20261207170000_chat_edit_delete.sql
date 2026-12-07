-- 내 채팅 고치기 · 지우기(12/7 석이 요청). 지우는 SQL(drop · truncate · 조건 없는 delete) 없음.
--
-- 규칙(가안 · 석이 확정 전):
--   - 내 채팅만, 열린 둥지에서만. 가린 채팅 · 전송 차단 글은 고치지도 지우지도 못해요(가린 까닭을 지우지 못하게).
--   - 고치기는 보이는 채팅(shown)만. 일부 가린 채팅(partly_masked)은 지우기만 돼요.
--   - 고친 글도 새 글처럼 둥지 지킴이 판정을 다시 받아요(서버 함수가 판정한 뒤 edit_chat()을 불러요).
--     걸리면 새 글과 같이 가리고 벌점을 매겨요. 전송 차단에 걸리면 글은 그대로 두고 벌점만 매겨요.
--   - 채팅 금지 · 정지 · 얼림 중에는 고치지 못해요(새 글과 같은 문 앞 확인). 지우기는 돼요.
--   - 흔적: 고친 글은 edited_at이 차서 화면이 '(수정됨)'을, 지운 글은 deleted_at이 차서 '삭제된 채팅입니다'를 보여요.
--   - 원문은 지우지 않아요. 고치기 전 글은 chat_message_edits에, 지운 글의 원문은 chat_messages.body에 남아 운영자만 봐요.

alter table public.chat_messages
  add column if not exists edited_at  timestamptz,
  add column if not exists deleted_at timestamptz;
comment on column public.chat_messages.edited_at is '마지막으로 고친 시각. 화면에 (수정됨)';
comment on column public.chat_messages.deleted_at is '지운 시각. 화면에 삭제된 채팅입니다. 원문(body)은 운영자용으로 남겨요';

-- 고치기 전 글(운영자만). 화면은 읽지 못해요(정책 없음).
create table public.chat_message_edits (
  id           bigint generated always as identity primary key,
  message_id   bigint      not null references public.chat_messages (id) on delete cascade,
  body         text        not null,
  shown_body   text,
  state        text        not null,
  rule_hits    text[]      not null default '{}',
  created_at   timestamptz not null default now()  -- 고친 시각
);
create index chat_message_edits_message_id_idx on public.chat_message_edits (message_id, id);
alter table public.chat_message_edits enable row level security;
comment on table public.chat_message_edits is '고치기 전 채팅(운영자 검토용). 화면은 읽지 못해요';

-- 지난 채팅 읽기(새 판): recent_chat()에 고친 시각 · 지웠는지를 더했어요. 지운 글은 글 · 닉네임을 비워 돌려줘요.
create function public.chat_page(p_nest_id bigint, p_before_id bigint default null, p_limit integer default 50)
returns table (id bigint, nickname text, shown_body text, state text, created_at timestamptz,
               edited_at timestamptz, deleted boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id,
         case when m.state = 'hidden' then null else p.nickname end,
         case when m.deleted_at is not null then null else m.shown_body end,
         m.state,
         m.created_at,
         m.edited_at,
         m.deleted_at is not null
    from public.chat_messages m
    join public.profiles p on p.id = m.user_id
   where m.nest_id = p_nest_id
     and m.state <> 'blocked'
     and (p_before_id is null or m.id < p_before_id)
   order by m.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke execute on function public.chat_page(bigint, bigint, integer) from public;
grant execute on function public.chat_page(bigint, bigint, integer) to anon, authenticated, service_role;

-- 옛 읽기 함수(웹이 chat_page로 바뀌기 전)도 지운 글의 글을 내보내지 않게 해요. 모양은 그대로예요.
create or replace function public.recent_chat(p_nest_id bigint, p_before_id bigint default null, p_limit integer default 50)
returns table (id bigint, nickname text, shown_body text, state text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id,
         case when m.state = 'hidden' then null else p.nickname end,
         case when m.deleted_at is not null then '삭제된 채팅입니다' else m.shown_body end,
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

-- 고치기: 서버 함수(비밀 키)만 불러요. 판정은 서버가 먼저 해서 넘겨줘요(post_chat()과 같은 값).
-- 돌려주는 값: {ok:false, code[, ends_at]} 또는 {ok:true, message{id,nickname,shown_body,state,created_at,edited_at}, sanction}
--   code: no_message · not_owner · closed · deleted · not_editable · same · stopped · muted · frozen · too_fast · blocked
create function public.edit_chat(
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
  v_until timestamptz;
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

  -- 문 앞 확인: 새 글과 같아요(정지 · 금지 · 얼림 · 속도)
  select max(ends_at) into v_until from public.sanctions
   where user_id = p_user_id and nest_id = v_msg.nest_id and kind = 'stop' and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'stopped', 'ends_at', v_until);
  end if;
  select max(ends_at) into v_until from public.sanctions
   where user_id = p_user_id and kind = 'mute' and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'muted', 'ends_at', v_until);
  end if;
  select max(ends_at) into v_until from public.nest_freezes
   where nest_id = v_msg.nest_id and ends_at > now();
  if v_until is not null then
    return jsonb_build_object('ok', false, 'code', 'frozen', 'ends_at', v_until);
  end if;
  if v_msg.edited_at > now() - interval '1 second'
     or exists (select 1 from public.chat_messages
                 where user_id = p_user_id and created_at > now() - interval '1 second') then
    return jsonb_build_object('ok', false, 'code', 'too_fast');
  end if;

  -- 전송 차단에 걸린 고침: 글은 그대로 두고 벌점만(원문은 고치기 전 글 기록에 남겨요)
  if p_state = 'blocked' then
    insert into public.chat_message_edits (message_id, body, shown_body, state, rule_hits)
    values (v_msg.id, p_body, null, 'blocked', coalesce(p_rule_hits, '{}'));
    v_pen := public.add_penalty(p_user_id, v_msg.nest_id, v_msg.id, p_points, p_reason);
    return jsonb_build_object('ok', false, 'code', 'blocked', 'sanction', v_pen->'sanction');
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
    'sanction', v_pen->'sanction');
end;
$$;
revoke execute on function public.edit_chat(bigint, uuid, text, text, text, text[], jsonb, integer, integer, text) from public, anon, authenticated;
grant execute on function public.edit_chat(bigint, uuid, text, text, text, text[], jsonb, integer, integer, text) to service_role;

-- 지우기: 로그인한 본인이 화면에서 바로 불러요. 모두의 화면에 'delete' 알림을 보내요.
-- 돌려주는 값: {ok:true[, already]} 또는 {ok:false, code}  code: not_signed_in · no_message · not_owner · closed · not_deletable
create function public.delete_chat(p_message_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_msg  public.chat_messages%rowtype;
  v_nest public.nests%rowtype;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  select * into v_msg from public.chat_messages where id = p_message_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_message');
  end if;
  if v_msg.user_id <> v_user then
    return jsonb_build_object('ok', false, 'code', 'not_owner');
  end if;
  if v_msg.deleted_at is not null then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select * into v_nest from public.nests where id = v_msg.nest_id;
  if v_nest.closed_at is not null or v_nest.closes_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if v_msg.state not in ('shown', 'partly_masked') then
    return jsonb_build_object('ok', false, 'code', 'not_deletable');
  end if;

  update public.chat_messages
     set deleted_at = now(), shown_body = null
   where id = v_msg.id;

  begin
    perform realtime.send(jsonb_build_object('id', v_msg.id), 'delete', 'nest:' || v_msg.nest_id, true);
  exception when others then
    null; -- 알림이 실패해도 지운 것은 남아요(다른 화면은 다시 읽을 때 바뀌어요)
  end;
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;
revoke execute on function public.delete_chat(bigint) from public, anon;
grant execute on function public.delete_chat(bigint) to authenticated, service_role;

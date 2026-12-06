-- 운영자 화면(피그마에 없음, nest/CLAUDE.md): 둥지 열기·닫기·다시 열기, 채팅창 얼리기(기존 freeze_nest), 검토 목록
-- 모두 서버 함수(비밀 키, service_role)만 불러요. 화면에서 직접 부르지 못해요.
-- 시연용 시계는 아직 확정 전이라(docs/decisions.md) 닫기·다시 열기 버튼으로 대신해요.
-- 둥지가 열려 있는 시간 24시간은 가안이에요(기획: 영업일 기준 24시간).
-- 검토에서 '되돌리기'를 고르면 그 글에 매긴 벌점 한 줄을 지워요(조치는 남겨요). 테이블·칸을 지우는 SQL은 없어요.

-- 발언 목록과 둥지 상태(운영자용)
create function public.operator_statements(p_limit integer default 50)
returns table (
  statement_id bigint, source text, source_ref text, title text, published_at timestamptz, role text,
  nest_id bigint, opened_at timestamptz, closes_at timestamptz, closed_at timestamptz,
  sectors bigint, signals bigint, messages bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.source, s.source_ref, s.title, s.published_at, s.role,
         n.id, n.opened_at, n.closes_at, n.closed_at,
         (select count(*) from public.nest_sectors x where x.nest_id = n.id),
         (select count(*) from public.nest_signals x where x.nest_id = n.id),
         (select count(*) from public.chat_messages x where x.nest_id = n.id)
    from public.statements s
    left join public.nests n on n.statement_id = s.id
   order by (n.id is null), s.published_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

-- 발언으로 둥지 열기. 이미 둥지가 있으면 그 둥지를 돌려줘요.
-- 섹터와 종목 건수(nest_sectors, nest_signals)는 둥지 리포트가 채워요.
create function public.open_nest(p_statement_id bigint, p_hours integer default 24)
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
  insert into public.nests (statement_id, opened_at, closes_at, title, one_line)
  values (p_statement_id, now(), now() + make_interval(hours => greatest(coalesce(p_hours, 24), 1)),
          coalesce(nullif(btrim(v_stmt.title), ''), '제목 없는 발언'), v_stmt.one_line)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'nest_id', v_id);
end;
$$;

-- 둥지 닫기(지금 닫혀요)
create function public.close_nest(p_nest_id bigint)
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
  return jsonb_build_object('ok', true);
end;
$$;

-- 다시 열기(리허설용): 지금부터 p_hours 동안 열어요. 채팅·투표 기록은 그대로예요.
create function public.reopen_nest(p_nest_id bigint, p_hours integer default 24)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.nests
     set closed_at = null,
         opened_at = least(opened_at, now()),
         closes_at = now() + make_interval(hours => greatest(coalesce(p_hours, 24), 1))
   where id = p_nest_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- 검토 목록: 판정이 걸린 글(일부 가림·가린 채팅·전송 차단). 원문은 운영자에게만 보여요.
create function public.operator_review_list(p_only_open boolean default true, p_limit integer default 50)
returns table (
  id bigint, nest_id bigint, nickname text, body text, shown_body text, state text,
  rule_hits text[], judge_ms integer, review_state text, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.nest_id, p.nickname, m.body, m.shown_body, m.state,
         m.rule_hits, m.judge_ms, m.review_state, m.created_at
    from public.chat_messages m
    join public.profiles p on p.id = m.user_id
   where m.state <> 'shown'
     and (not coalesce(p_only_open, true) or m.review_state in ('none', 'pending'))
   order by m.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

-- 검토하기: confirmed(판정이 맞음) 또는 overturned(되돌리기: 글을 다시 보이게 하고 그 글의 벌점을 지움)
create function public.review_chat(p_message_id bigint, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg public.chat_messages%rowtype;
  v_nick text;
begin
  if p_decision not in ('confirmed', 'overturned') then
    return jsonb_build_object('ok', false, 'code', 'bad_decision');
  end if;
  select * into v_msg from public.chat_messages where id = p_message_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'no_message');
  end if;

  if p_decision = 'confirmed' then
    update public.chat_messages set review_state = 'confirmed' where id = p_message_id;
    return jsonb_build_object('ok', true, 'restored', false);
  end if;

  update public.chat_messages
     set review_state = 'overturned', state = 'shown', shown_body = body
   where id = p_message_id
  returning * into v_msg;
  delete from public.penalties where message_id = p_message_id;
  select nickname into v_nick from public.profiles where id = v_msg.user_id;

  return jsonb_build_object(
    'ok', true, 'restored', true,
    'message', jsonb_build_object(
      'id', v_msg.id, 'nickname', v_nick, 'shown_body', v_msg.shown_body,
      'state', v_msg.state, 'created_at', v_msg.created_at),
    'nest_id', v_msg.nest_id);
end;
$$;

revoke execute on function public.operator_statements(integer) from public, anon, authenticated;
revoke execute on function public.open_nest(bigint, integer) from public, anon, authenticated;
revoke execute on function public.close_nest(bigint) from public, anon, authenticated;
revoke execute on function public.reopen_nest(bigint, integer) from public, anon, authenticated;
revoke execute on function public.operator_review_list(boolean, integer) from public, anon, authenticated;
revoke execute on function public.review_chat(bigint, text) from public, anon, authenticated;
grant execute on function public.operator_statements(integer) to service_role;
grant execute on function public.open_nest(bigint, integer) to service_role;
grant execute on function public.close_nest(bigint) to service_role;
grant execute on function public.reopen_nest(bigint, integer) to service_role;
grant execute on function public.operator_review_list(boolean, integer) to service_role;
grant execute on function public.review_chat(bigint, text) to service_role;

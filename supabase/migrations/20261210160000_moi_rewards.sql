-- 41. 모이 받기(12/10 동동 요청, 기획서 6절 '모이'. 규칙 · 수는 가안, 관리자 확인 필요)
--
-- 둥지 리포트(게시물 · 관련 종목)를 끝까지 본 사람이 목록 끝의 '모이 받기'를 누르면 모이를 받아요. 둥지마다 한 번이에요.
-- 모이는 현금으로 바꾸지 않고, 신호 · 투표 결과에 쓰지 않아요. 수는 지어 넣지 않고 줄을 넣어 SQL이 세요(루트 CLAUDE.md 3절 8번).
-- 출석 · 투표로 모으기, 하루 상한, 주간 인기 프로필은 이 파일에 없어요(다음 일).
--
-- 만드는 것
--   1 moi_rewards: 받은 모이(이용자 · 둥지 · 종류마다 한 줄). 종류는 지금 'report' 하나예요.
--   2 moi_tokens: 일회용 토큰(이용자 · 둥지마다 한 줄). 둥지에 들어올 때 받고, 목록 끝에서 한 번 쓰면 끝나요.
--   3 moi_report_start(둥지): 토큰을 내줘요. 이미 받았으면 claimed. 로그인이 없으면 not_signed_in(함수가 있는지만 알려 줘요).
--   4 moi_report_claim(둥지, 토큰): 토큰이 맞고 아직 안 썼으면 모이 한 줄을 넣어요. 한 번에 1개(가안).
--   5 my_moi(): 내 모이. 모이 받기로 받은 수 + 내 채팅이 받은 모이 수(my_profile_home()의 feeds_received와 같은 셈).
--
-- 지우는 SQL은 없어요(drop · truncate · delete 없음). 화면은 두 표를 직접 읽거나 쓰지 않고 함수로만 다뤄요.

-- ── 1 받은 모이 ────────────────────────────────────────────────────
create table public.moi_rewards (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  nest_id    bigint      not null references public.nests (id) on delete cascade,
  kind       text        not null check (kind in ('report')),
  amount     integer     not null check (amount > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, nest_id, kind)
);
alter table public.moi_rewards enable row level security;
comment on table public.moi_rewards is
  '모이 받기로 받은 모이(이용자 · 둥지 · 종류마다 한 줄, 12/10 동동, 가안). 화면은 moi_report_claim() · my_moi()로만 다뤄요';
-- 정책 · GRANT를 두지 않아요(함수로만).

-- ── 2 일회용 토큰 ──────────────────────────────────────────────────
create table public.moi_tokens (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  nest_id    bigint      not null references public.nests (id) on delete cascade,
  token      uuid        not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  used_at    timestamptz,
  primary key (user_id, nest_id)
);
alter table public.moi_tokens enable row level security;
comment on table public.moi_tokens is
  '모이 받기 일회용 토큰(이용자 · 둥지마다 한 줄, 12/10 동동). moi_report_start()가 내주고 moi_report_claim()이 한 번 써요';
-- 정책 · GRANT를 두지 않아요(함수로만).

-- ── 3 토큰 받기 ────────────────────────────────────────────────────
-- 돌려주는 값: {ok, code, token?}. code: ready(토큰 줌) · claimed(이미 받음) · not_signed_in · no_nest.
create function public.moi_report_start(p_nest_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_token uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  if not exists (select 1 from public.nests n where n.id = p_nest_id) then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  if exists (select 1 from public.moi_rewards r
              where r.user_id = v_uid and r.nest_id = p_nest_id and r.kind = 'report') then
    return jsonb_build_object('ok', true, 'code', 'claimed');
  end if;
  -- 다시 들어오면 새 토큰으로 바꿔요(앞 토큰은 못 써요).
  insert into public.moi_tokens (user_id, nest_id)
  values (v_uid, p_nest_id)
  on conflict (user_id, nest_id) do update
    set token = gen_random_uuid(), created_at = now(), used_at = null
  returning token into v_token;
  return jsonb_build_object('ok', true, 'code', 'ready', 'token', v_token);
end;
$$;
revoke execute on function public.moi_report_start(bigint) from public;
grant execute on function public.moi_report_start(bigint) to anon, authenticated;

-- ── 4 모이 받기 ────────────────────────────────────────────────────
-- 돌려주는 값: {ok, code, moi?}. code: done · already(이미 받음) · bad_token · not_signed_in. moi는 내 모이(my_moi()의 total).
create function public.moi_report_claim(p_nest_id bigint, p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_done integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  if exists (select 1 from public.moi_rewards r
              where r.user_id = v_uid and r.nest_id = p_nest_id and r.kind = 'report') then
    return jsonb_build_object('ok', true, 'code', 'already', 'moi', (public.my_moi() ->> 'total')::bigint);
  end if;
  -- 토큰은 한 번만 써요(같은 토큰으로 두 번 부르면 두 번째는 bad_token).
  update public.moi_tokens t
     set used_at = now()
   where t.user_id = v_uid and t.nest_id = p_nest_id and t.token = p_token and t.used_at is null;
  get diagnostics v_done = row_count;
  if v_done = 0 then
    return jsonb_build_object('ok', false, 'code', 'bad_token');
  end if;
  insert into public.moi_rewards (user_id, nest_id, kind, amount)
  values (v_uid, p_nest_id, 'report', 1)
  on conflict (user_id, nest_id, kind) do nothing;
  return jsonb_build_object('ok', true, 'code', 'done', 'moi', (public.my_moi() ->> 'total')::bigint);
end;
$$;
revoke execute on function public.moi_report_claim(bigint, uuid) from public, anon;
grant execute on function public.moi_report_claim(bigint, uuid) to authenticated;

-- ── 5 내 모이 ──────────────────────────────────────────────────────
-- 돌려주는 값: {earned, received, total}. 로그인이 없으면 null.
create function public.my_moi()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then null else (
    select jsonb_build_object('earned', e.n, 'received', r.n, 'total', e.n + r.n)
      from (select coalesce(sum(w.amount), 0)::bigint as n
              from public.moi_rewards w where w.user_id = auth.uid()) e,
           (select count(*)::bigint as n
              from public.chat_feeds f
              join public.chat_messages m on m.id = f.message_id
             where m.user_id = auth.uid()) r
  ) end;
$$;
revoke execute on function public.my_moi() from public, anon;
grant execute on function public.my_moi() to authenticated;

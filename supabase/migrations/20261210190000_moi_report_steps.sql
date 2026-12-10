-- 44. 모이 받기: 순서대로 봤는지 서버에서 확인(12/10 도연, 기획서 6절 '일회용 토큰으로 카드를 순서대로 봤는지 확인', 규칙은 가안)
--
-- 41번까지는 둥지에 들어올 때 받은 토큰을 그대로 내면 모이를 줬어요(목록 끝까지 봤는지는 화면만 알았어요).
-- 이제 토큰이 두 단계예요: 둥지에 들어옴(start) → 목록 끝이 화면에 보임(seen, 토큰을 새것으로 바꿈) → 모이 받기(claim).
-- seen을 거치지 않은 토큰으로는 모이를 받지 못해요. 단계를 건너뛰거나 순서를 바꾸면 막혀요.
-- 서버가 아는 것은 '화면이 단계를 순서대로 알렸다'까지예요. 사람이 실제로 읽었는지는 알 수 없어요.
--
-- 바뀌는 것
--   1 moi_tokens.seen_at 칸: 목록 끝을 본 시각(비어 있으면 아직 안 봄)
--   2 moi_report_start(둥지): 모양 그대로. 새 토큰을 줄 때 seen_at도 비워요(create or replace)
--   3 moi_report_seen(둥지, 토큰): 새 함수. 토큰이 맞고 아직 안 본 것이면 새 토큰으로 바꿔 돌려줘요
--   4 moi_report_claim(둥지, 토큰): 모양 그대로. seen을 거친 토큰만 받아요. 안 거쳤으면 not_seen(create or replace)
--   5 모이 표 네 개에서 쓰지 않는 기본 권한(TRUNCATE · TRIGGER · REFERENCES) 거두기(20번이 채팅 · 투표 표에 한 것과 같음)
--
-- 지우는 SQL은 없어요(drop · truncate · delete 없음). 권한을 거두는 revoke가 있어요.
-- 적용할 때 아직 쓰지 않은 토큰은 seen_at이 비어 있어 한 번 막혀요. 화면이 '다시 눌러 주세요'를 보이고, 다시 누르면 새 토큰으로 받아요.
-- 웹은 44번 전후 어느 쪽에서도 돌아가요(moi_report_seen이 없으면 전처럼 start 토큰으로 받아요).

-- ── 1 본 시각 ──────────────────────────────────────────────────────
alter table public.moi_tokens add column seen_at timestamptz;
comment on column public.moi_tokens.seen_at is
  '목록 끝이 화면에 보였다고 알린 시각(moi_report_seen()). 비어 있으면 모이 받기를 막아요';
comment on table public.moi_tokens is
  '모이 받기 일회용 토큰(이용자 · 둥지마다 한 줄, 12/10 동동). moi_report_start()가 내주고 moi_report_seen()이 한 번 바꾸고 moi_report_claim()이 한 번 써요';

-- ── 2 토큰 받기 ────────────────────────────────────────────────────
-- 돌려주는 값: {ok, code, token?}. code: ready(토큰 줌) · claimed(이미 받음) · not_signed_in · no_nest. (41번과 같음)
create or replace function public.moi_report_start(p_nest_id bigint)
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
  -- 다시 들어오면 새 토큰으로 바꾸고 처음 단계로 돌아가요(앞 토큰은 못 써요).
  insert into public.moi_tokens (user_id, nest_id)
  values (v_uid, p_nest_id)
  on conflict (user_id, nest_id) do update
    set token = gen_random_uuid(), created_at = now(), used_at = null, seen_at = null
  returning token into v_token;
  return jsonb_build_object('ok', true, 'code', 'ready', 'token', v_token);
end;
$$;

-- ── 3 목록 끝을 봄 ─────────────────────────────────────────────────
-- 돌려주는 값: {ok, code, token?}. code: seen(새 토큰 줌) · claimed(이미 받음) · bad_token · not_signed_in.
create function public.moi_report_seen(p_nest_id bigint, p_token uuid)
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
  if exists (select 1 from public.moi_rewards r
              where r.user_id = v_uid and r.nest_id = p_nest_id and r.kind = 'report') then
    return jsonb_build_object('ok', true, 'code', 'claimed');
  end if;
  -- start가 준 토큰만 한 번 바꿔요(이미 바꾼 토큰 · 쓴 토큰 · 남의 토큰은 bad_token).
  update public.moi_tokens t
     set token = gen_random_uuid(), seen_at = now()
   where t.user_id = v_uid and t.nest_id = p_nest_id and t.token = p_token
     and t.used_at is null and t.seen_at is null
  returning t.token into v_token;
  if v_token is null then
    return jsonb_build_object('ok', false, 'code', 'bad_token');
  end if;
  return jsonb_build_object('ok', true, 'code', 'seen', 'token', v_token);
end;
$$;
revoke execute on function public.moi_report_seen(bigint, uuid) from public, anon;
grant execute on function public.moi_report_seen(bigint, uuid) to authenticated;

-- ── 4 모이 받기 ────────────────────────────────────────────────────
-- 돌려주는 값: {ok, code, moi?}. code: done · already(이미 받음) · not_seen(목록 끝을 보기 전) · bad_token · not_signed_in.
create or replace function public.moi_report_claim(p_nest_id bigint, p_token uuid)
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
  -- seen을 거친 토큰만, 한 번만 써요.
  update public.moi_tokens t
     set used_at = now()
   where t.user_id = v_uid and t.nest_id = p_nest_id and t.token = p_token
     and t.used_at is null and t.seen_at is not null;
  get diagnostics v_done = row_count;
  if v_done = 0 then
    if exists (select 1 from public.moi_tokens t
                where t.user_id = v_uid and t.nest_id = p_nest_id and t.token = p_token
                  and t.used_at is null and t.seen_at is null) then
      return jsonb_build_object('ok', false, 'code', 'not_seen');
    end if;
    return jsonb_build_object('ok', false, 'code', 'bad_token');
  end if;
  insert into public.moi_rewards (user_id, nest_id, kind, amount)
  values (v_uid, p_nest_id, 'report', 1)
  on conflict (user_id, nest_id, kind) do nothing;
  return jsonb_build_object('ok', true, 'code', 'done', 'moi', (public.my_moi() ->> 'total')::bigint);
end;
$$;

-- ── 5 쓰지 않는 기본 권한 거두기 ───────────────────────────────────
-- 모이 표는 함수로만 다뤄요. 화면 역할에 남아 있던 기본 권한을 거둬요(정책이 없어 읽기 · 쓰기는 원래 막혀 있어요).
revoke truncate, trigger, references on table
  public.moi_rewards, public.moi_tokens, public.moi_events, public.moi_badges
  from anon, authenticated;

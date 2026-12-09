-- 36. 시연 커뮤니티 채우기: 가상 이용자와 그 활동을 담는 DB 변경(12/9 석이가 정함, '시연 커뮤니티 채우기 기획서' 3 · 4 · 5 · 7 · 10절)
--
-- 둥지가 실제로 쓰이는 서비스처럼 보이도록 가상 이용자의 활동을 DB에 실제 줄로 넣고, 화면은 지금처럼 DB가 센 값을 읽어요.
-- 가상이라는 사실은 화면에 표시하지 않고 이 표(crowd_users) · 코드 주석 · docs/decisions.md에 남겨요(12/9 석이).
--
-- 만드는 것
--   1 crowd_users: 가상 이용자를 가려내는 표 하나. 통계 · 둥지 지킴이 데이터에서 뺄 때 이 표만 봐요
--     crowd_join(): 가상 계정(만들 때 app_metadata에 crowd: true)만 프로필 · 그림을 만들고 이 표에 넣어요
--   2 nest_scraps: 게시물 스크랩을 DB에도 남겨 수를 세요(기획서 2절 6번). 내 스크랩은 지금처럼 브라우저에도 남아요
--     set_nest_scrap() · nest_scrap_many(): 하트(set_nest_like() · nest_like_many())와 같은 규칙
--   3 stock_room_lines: 가상 영웅문S# 종목방의 채팅(7절). 둥지 채팅이 아니에요
--     stock_room_page() · stock_room_info(): 종목방 글 · 참여 인원 읽기
--     stock_room_brief(): 종목 시트 종목방 칸의 '참여 인원' · '최근 채팅'을 이 종목방에서 읽게 바꿔요(닫힌 둥지에도 같게)
--   4 app_settings: 서버만 읽고 쓰는 설정. 'crowd'(활동 엔진 켜고 끄기 · 세기 · 폭주 장면, 칸은 엔진이 정해요)
--   5 가상 이용자 활동 넣기(서버 비밀 키만): crowd_vote · crowd_feed · crowd_like · crowd_scrap ·
--     crowd_past_chat(닫힌 둥지의 지난 채팅) · crowd_room_chat(종목방 글) · crowd_report(폭주 장면의 신고),
--     채운 양 보기 crowd_nest_counts
--   6 nest_live_stats(): 둥지 하나의 하트 · 스크랩 · 채팅 · 모이 · 투표 결과 · 최근 5분 가상 이용자 수를 한 번에(4절)
--   7 nest_sanction_notes(): 남이 받은 조치 안내 줄을 다시 그릴 때 읽어요(누구인지 없이, 걸린 규칙 이름만)
--   8 operator_judged_chats(): 운영자 '판정 현황'이 가상 채팅을 빼고 세게(10절)
--   9 chat_messages 색인(둥지 · 시각): 최근 몇 분 채팅을 세는 함수(자동 얼리기 · nest_live_stats)가 덜 읽게
--
-- 가상 활동을 넣는 함수의 규칙
--   - 가상 이용자(crowd_users)의 줄만 만들어요. 실제 이용자 id를 주면 그 줄은 건너뛰어요('not_crowd').
--   - 기존 함수와 같은 검사를 해요: 종목마다 한 사람 1표, 그 둥지의 종목만, 하트 · 스크랩 · 모이는 한 사람 1번,
--     1분에 30번까지(하트 · 스크랩 · 모이), 가린 채팅 · 지운 채팅 · 내 채팅에는 모이를 주지 않아요.
--   - 시각(at)을 주면 그 시각으로 넣어요(닫힌 둥지 채우기). 투표 · 모이 · 지난 채팅은 그 시각에 둥지가 열려 있어야 해요
--     (연 때 ≤ at < 닫힌 때). 그래서 '마감 뒤에 들어온 표'가 생기지 않아요. 앞날 시각은 받지 않아요. 비우면 지금이에요.
--   - 가상 이용자는 실제 이용자의 채팅에 모이를 주거나 신고하지 않아요(4절 '지킬 선'): 가상 이용자의 글에만 해요.
--   - 투표는 신호(nest_signals)의 건수를 읽지 않아요. 그 둥지에 그 종목이 있는지만 봐요(루트 CLAUDE.md 4절).
--   - 가상 투표는 이상 투표 확인(vote_signals)을 거치지 않아요. 운영자 화면의 이상 투표에 가상 표가 들어가지 않게 하려는 거예요(10절).
--   - 열린 둥지의 가상 채팅은 이 파일의 함수가 아니라 실제 이용자와 같은 길(서버 → 둥지 지킴이 판정 → post_chat())로 들어가요.
--     crowd_past_chat()은 이미 닫힌 둥지에만, 둥지 지킴이 규칙을 통과한 보통 글만 넣어요(문장 묶음의 시험이 지켜요).
--   - 한 번에 1,000줄까지. 줄의 모양이 틀리면(번호 · 시각을 읽지 못함) 통째로 실패해요.
-- 숫자(5분, 1분에 30번, 1,000줄, 200자)는 가안이에요.
--
-- 지우는 SQL: set_nest_scrap()이 본인의 스크랩 한 줄만 지워요(조건 있는 delete, 하트 취소와 같음).
-- drop · truncate · 조건 없는 delete는 없어요. stock_room_brief()는 create or replace라 돌려주는 모양이 같아요.
-- 걷어내기(발표 뒤, 관리자가 정함): 가상 계정을 지우면 그 계정의 채팅 · 투표 · 모이 · 하트 · 스크랩 · 종목방 글이 함께 지워져요.

-- ── 1 가상 이용자 ────────────────────────────────────────────────

create table public.crowd_users (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.crowd_users enable row level security;
comment on table public.crowd_users is
  '가상 이용자(시연 커뮤니티 채우기, 12/9 석이). 통계 · 둥지 지킴이 데이터에서 뺄 때 이 표만 봐요. 화면은 읽지 못해요';
-- 정책을 두지 않아요(화면은 못 읽어요). 활동 엔진(서버)만 읽어요. 넣기는 crowd_join()으로만.
grant select on table public.crowd_users to service_role;

-- 가상 이용자 등록: 프로필(닉네임 · 그림 · 가입 시각)을 만들고 crowd_users에 넣어요. nest/scripts/crowd-users.mjs가 불러요.
-- 실제 이용자를 가상으로 잘못 넣지 않게, 만들 때 app_metadata에 crowd: true를 단 계정만 받아요(이용자는 이 칸을 고치지 못해요).
-- 다시 불러도 돼요: 프로필이 있으면 닉네임은 그대로 두고 그림만 바꿔요.
-- 돌려주는 값: {ok:false, code} 또는 {ok:true, created, nickname, avatar}
create function public.crowd_join(p_user_id uuid, p_nickname text, p_avatar text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick    text := btrim(coalesce(p_nickname, ''));
  v_created boolean := false;
  v_row     public.profiles%rowtype;
begin
  if not exists (select 1 from auth.users u
                  where u.id = p_user_id and u.raw_app_meta_data ->> 'crowd' = 'true') then
    return jsonb_build_object('ok', false, 'code', 'not_crowd_account');
  end if;
  if p_avatar is not null and p_avatar !~ '^face-(0[1-9]|1[0-9]|2[01])$' then
    return jsonb_build_object('ok', false, 'code', 'bad_avatar');
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    if char_length(v_nick) not between 1 and 12 then
      return jsonb_build_object('ok', false, 'code', 'bad_nickname');
    end if;
    begin
      insert into public.profiles (id, nickname) values (p_user_id, v_nick);
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'code', 'nickname_taken');
    end;
    v_created := true;
  end if;

  update public.profiles
     set avatar = coalesce(p_avatar, avatar),
         joined_at = coalesce(joined_at, now())
   where id = p_user_id
  returning * into v_row;
  insert into public.crowd_users (user_id) values (p_user_id) on conflict (user_id) do nothing;
  return jsonb_build_object('ok', true, 'created', v_created, 'nickname', v_row.nickname, 'avatar', v_row.avatar);
end;
$$;
revoke execute on function public.crowd_join(uuid, text, text) from public, anon, authenticated;
grant execute on function public.crowd_join(uuid, text, text) to service_role;

-- ── 2 게시물 스크랩 ──────────────────────────────────────────────
-- 하트(nest_likes)와 같은 모양이에요. 둥지마다 한 사람 1번, 다시 누르면 취소. 열린 · 닫힌 둥지 모두 돼요.
-- 누가 스크랩했는지는 화면에 나가지 않아요. 스크랩은 신호 · 투표 결과에 쓰지 않아요.

create table public.nest_scraps (
  nest_id    bigint      not null references public.nests (id) on delete cascade,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (nest_id, user_id)
);
create index nest_scraps_user_created_idx on public.nest_scraps (user_id, created_at desc);
alter table public.nest_scraps enable row level security;
comment on table public.nest_scraps is
  '키무새 게시물 스크랩. 화면은 직접 읽거나 쓰지 않고 set_nest_scrap() · nest_scrap_many() · nest_live_stats()로만 다뤄요';
-- 정책 · GRANT를 두지 않아요: 화면은 아래 함수만 불러요.

-- 스크랩 · 취소(로그인한 이용자, 1분에 30번까지). set_nest_like()(DB 변경 32번)와 같은 규칙이에요.
create function public.set_nest_scrap(p_nest_id bigint, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_recent integer;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in');
  end if;
  if not exists (select 1 from public.nests where id = p_nest_id) then
    return jsonb_build_object('ok', false, 'code', 'no_nest');
  end if;
  select count(*) into v_recent from public.nest_scraps
   where user_id = v_user and created_at > now() - interval '1 minute';
  if p_on and v_recent >= 30 then
    return jsonb_build_object('ok', false, 'code', 'too_many');
  end if;

  if p_on then
    insert into public.nest_scraps (nest_id, user_id)
    values (p_nest_id, v_user)
    on conflict (nest_id, user_id) do nothing;
  else
    delete from public.nest_scraps where nest_id = p_nest_id and user_id = v_user;
  end if;

  return jsonb_build_object(
    'ok', true,
    'scrapped', p_on,
    'scraps', (select count(*) from public.nest_scraps where nest_id = p_nest_id)
  );
end;
$$;
revoke execute on function public.set_nest_scrap(bigint, boolean) from public, anon;
grant execute on function public.set_nest_scrap(bigint, boolean) to authenticated;

-- 08 둥지 보관함: 둥지 여럿의 스크랩 수와 내가 했는지. 스크랩이 있는 둥지만 돌려줘요(화면은 없으면 0).
create function public.nest_scrap_many(p_nest_ids bigint[])
returns table (nest_id bigint, scraps bigint, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.nest_id, count(*), coalesce(bool_or(s.user_id = auth.uid()), false)
    from public.nest_scraps s
   where s.nest_id = any (coalesce(p_nest_ids, '{}'::bigint[]))
   group by s.nest_id;
$$;
revoke execute on function public.nest_scrap_many(bigint[]) from public;
grant execute on function public.nest_scrap_many(bigint[]) to anon, authenticated, service_role;

-- ── 3 가상 종목방 ────────────────────────────────────────────────
-- 키움 공식 API에는 종목 채팅방이 없어서(12/9 명세 확인) 종목마다 가상 종목방을 만들어 채워요(7절).
-- 둥지 채팅이 아니라서 닫힌 둥지에서도 보여요(12/8 '닫힌 둥지의 대화는 볼 수 없음'의 예외, 12/9 석이).
-- 글은 가상 이용자만 써요(crowd_room_chat). 실제 이용자가 보내는 종목방 글은 지금처럼 화면에만 남아요.

create table public.stock_room_lines (
  id         bigint      generated always as identity primary key,
  stock_id   text        not null references public.stocks (id),
  user_id    uuid        not null references public.profiles (id) on delete cascade,
  body       text        not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index stock_room_lines_stock_idx on public.stock_room_lines (stock_id, created_at desc, id desc);
create index stock_room_lines_user_idx on public.stock_room_lines (user_id);
alter table public.stock_room_lines enable row level security;
comment on table public.stock_room_lines is
  '가상 영웅문S# 종목방 채팅(시연 커뮤니티 채우기 7절). 가상 이용자만 써요. 화면은 stock_room_page() · stock_room_info() · stock_room_brief()로만 읽어요';
-- 정책 · GRANT를 두지 않아요.

-- 종목방 글 읽기(04 종목 채팅방 화면): 새 글부터. 더 보기는 마지막 줄의 시각 · 번호를 넘겨요.
create function public.stock_room_page(
  p_stock_id  text,
  p_before_at timestamptz default null,
  p_before_id bigint default null,
  p_limit     integer default 50
)
returns table (id bigint, nickname text, avatar text, body text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, p.nickname, p.avatar, l.body, l.created_at
    from public.stock_room_lines l
    join public.profiles p on p.id = l.user_id
   where l.stock_id = p_stock_id
     and (p_before_at is null
          or (l.created_at, l.id) < (p_before_at, coalesce(p_before_id, 9223372036854775807)))
   order by l.created_at desc, l.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke execute on function public.stock_room_page(text, timestamptz, bigint, integer) from public;
grant execute on function public.stock_room_page(text, timestamptz, bigint, integer) to anon, authenticated, service_role;

-- 종목방 요약(04 채팅방 목록 · 종목 시트): 종목마다 글을 쓴 사람 수와 가장 새 글. 한 번에 200종목까지.
create function public.stock_room_info(p_stock_ids text[])
returns table (stock_id text, people bigint, last_id bigint, last_nickname text, last_body text, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id,
         (select count(distinct l.user_id) from public.stock_room_lines l where l.stock_id = s.id),
         lt.id, lt.nickname, lt.body, lt.created_at
    from public.stocks s
    left join lateral (
      select l.id, p.nickname, l.body, l.created_at
        from public.stock_room_lines l
        join public.profiles p on p.id = l.user_id
       where l.stock_id = s.id
       order by l.created_at desc, l.id desc
       limit 1
    ) lt on true
   where s.id = any ((coalesce(p_stock_ids, '{}'::text[]))[1:200]);
$$;
revoke execute on function public.stock_room_info(text[]) from public;
grant execute on function public.stock_room_info(text[]) to anon, authenticated, service_role;

-- 종목 시트의 종목방 칸(DB 변경 24 · 31번을 고쳐요, 모양은 그대로).
--   종가 · 등락률: 그대로(키움 일봉에서 SQL이 계산)
--   people · last_*: 이 둥지 채팅에서 종목 이름을 말한 것 대신, 가상 종목방(stock_room_lines)에 글을 쓴 사람 수와 가장 새 글.
--     둥지 채팅이 아니라서 닫힌 둥지에도 같게 돌려줘요. last_edited_at은 늘 비어요(종목방 글은 고치지 않아요).
--   p_nest_id는 모양을 지키려고 받기만 해요.
create or replace function public.stock_room_brief(p_nest_id bigint, p_stock_id text)
returns table (
  trade_date     date,
  close          numeric,
  change_pct     numeric,
  people         bigint,
  last_id        bigint,
  last_nickname  text,
  last_body      text,
  last_at        timestamptz,
  last_edited_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with px as (
    select d.trade_date, d.close,
           lag(d.close) over (order by d.trade_date) as prev
      from (select trade_date, close from public.prices_daily
             where stock_id = p_stock_id
             order by trade_date desc limit 2) d
  ),
  last_px as (
    select trade_date, close,
           case when prev is null or prev = 0 then null
                else round((close - prev) / prev * 100, 2) end as change_pct
      from px order by trade_date desc limit 1
  ),
  room as (
    select r.people, r.last_id, r.last_nickname, r.last_body, r.last_at
      from public.stock_room_info(array[p_stock_id]) r
  )
  select lp.trade_date, lp.close, lp.change_pct,
         coalesce(rm.people, 0),
         rm.last_id, rm.last_nickname, rm.last_body, rm.last_at, null::timestamptz
    from (select 1) one
    left join last_px lp on true
    left join room rm on true;
$$;

-- ── 4 서비스 설정 ────────────────────────────────────────────────
-- 서버(비밀 키)만 읽고 써요. 'crowd'는 활동 엔진이 읽어요(켜짐 on, 세기, 폭주 장면 둥지, 마지막으로 돈 시각 등. 칸은 엔진이 정해요, 가안).
-- 시연용 시계(노션 개발 페이지 15절의 app_settings)를 만들면 여기에 둬요.

create table public.app_settings (
  key        text        primary key,
  value      jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
comment on table public.app_settings is '서비스 설정(서버만). crowd: 가상 이용자 활동 엔진(가안)';
grant select, insert, update on table public.app_settings to service_role;

insert into public.app_settings (key, value) values ('crowd', '{"on": false}'::jsonb)
on conflict (key) do nothing;

-- ── 5 가상 이용자 활동 넣기(서버 비밀 키만) ────────────────────────────
-- p_rows는 JSON 배열이에요. 줄마다 결과를 세어 {ok, inserted, skipped: {까닭: 줄 수}}로 돌려줘요.

-- 투표: [{nest_id, stock_id, user_id, direction: 'up'|'down', at?}]
-- cast_vote()와 같은 검사(종목마다 한 사람 1표 · 둥지가 열려 있던 때 · 그 둥지의 종목). 이상 투표 확인은 하지 않아요(위 규칙).
create function public.crowd_vote(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   jsonb;
  v_nest  public.nests%rowtype;
  v_nid   bigint;
  v_stock text;
  v_user  uuid;
  v_dir   text;
  v_at    timestamptz;
  v_code  text;
  v_done  integer := 0;
  v_skip  jsonb := '{}'::jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_rows');
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    return jsonb_build_object('ok', false, 'code', 'too_many_rows');
  end if;

  for v_row in select e.value from jsonb_array_elements(p_rows) as e(value) loop
    v_nid   := (v_row ->> 'nest_id')::bigint;
    v_stock := v_row ->> 'stock_id';
    v_user  := (v_row ->> 'user_id')::uuid;
    v_dir   := v_row ->> 'direction';
    v_at    := coalesce((v_row ->> 'at')::timestamptz, now());
    if v_nest.id is distinct from v_nid then
      select * into v_nest from public.nests where id = v_nid;
    end if;

    v_code := case
      when not exists (select 1 from public.crowd_users c where c.user_id = v_user) then 'not_crowd'
      when v_dir is null or v_dir not in ('up', 'down') then 'bad_direction'
      when v_nest.id is null then 'no_nest'
      when v_at > now() then 'future'
      when v_at < v_nest.opened_at or v_at >= least(v_nest.closes_at, v_nest.closed_at) then 'not_open'
      when not exists (select 1 from public.nest_signals s
                        where s.nest_id = v_nid and s.stock_id = v_stock) then 'no_stock'
    end;

    if v_code is null then
      insert into public.votes (nest_id, stock_id, user_id, direction, created_at)
      values (v_nid, v_stock, v_user, v_dir, v_at)
      on conflict (nest_id, stock_id, user_id) do nothing;
      if found then
        v_done := v_done + 1;
      else
        v_code := 'already';
      end if;
    end if;
    if v_code is not null then
      v_skip := v_skip || jsonb_build_object(v_code, coalesce((v_skip ->> v_code)::integer, 0) + 1);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'inserted', v_done, 'skipped', v_skip);
end;
$$;

-- 모이: [{message_id, user_id, at?}]
-- give_feed()와 같은 검사(한 글에 한 사람 1번 · 내 채팅 · 가린 채팅 · 지운 채팅 안 됨 · 둥지가 열려 있던 때 · 1분에 30번).
-- 더해서 가상 이용자의 글에만 줘요. 지금 열린 둥지의 모이는 give_feed()처럼 채널 'nest:<id>'의 'feed'로 수를 알려요.
create function public.crowd_feed(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   jsonb;
  v_msg   public.chat_messages%rowtype;
  v_nest  public.nests%rowtype;
  v_mid   bigint;
  v_user  uuid;
  v_at    timestamptz;
  v_code  text;
  v_done  integer := 0;
  v_skip  jsonb := '{}'::jsonb;
  v_live  bigint[] := '{}';
  v_id    bigint;
  v_feeds integer;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_rows');
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    return jsonb_build_object('ok', false, 'code', 'too_many_rows');
  end if;

  for v_row in select e.value from jsonb_array_elements(p_rows) as e(value) loop
    v_mid  := (v_row ->> 'message_id')::bigint;
    v_user := (v_row ->> 'user_id')::uuid;
    v_at   := coalesce((v_row ->> 'at')::timestamptz, now());
    if v_msg.id is distinct from v_mid then
      select * into v_msg from public.chat_messages where id = v_mid;
    end if;
    if v_msg.id is not null and v_nest.id is distinct from v_msg.nest_id then
      select * into v_nest from public.nests where id = v_msg.nest_id;
    end if;

    v_code := case
      when not exists (select 1 from public.crowd_users c where c.user_id = v_user) then 'not_crowd'
      when v_msg.id is null then 'no_message'
      when not exists (select 1 from public.crowd_users c where c.user_id = v_msg.user_id) then 'not_crowd_message'
      when v_msg.user_id = v_user then 'own_message'
      when v_msg.state not in ('shown', 'partly_masked') or v_msg.deleted_at is not null then 'hidden'
      when v_at > now() then 'future'
      when v_at < v_msg.created_at then 'before_message'
      when v_at < v_nest.opened_at or v_at >= least(v_nest.closes_at, v_nest.closed_at) then 'not_open'
      when exists (select 1 from public.chat_feeds f
                    where f.message_id = v_mid and f.user_id = v_user) then 'already'
      when (select count(*) from public.chat_feeds f
             where f.user_id = v_user
               and f.created_at > v_at - interval '1 minute' and f.created_at <= v_at) >= 30 then 'too_many'
    end;

    if v_code is null then
      insert into public.chat_feeds (message_id, nest_id, user_id, created_at)
      values (v_mid, v_msg.nest_id, v_user, v_at)
      on conflict (message_id, user_id) do nothing;
      if found then
        v_done := v_done + 1;
        if v_nest.closed_at is null and v_nest.closes_at > now() and not (v_mid = any (v_live)) then
          v_live := array_append(v_live, v_mid);
        end if;
      else
        v_code := 'already';
      end if;
    end if;
    if v_code is not null then
      v_skip := v_skip || jsonb_build_object(v_code, coalesce((v_skip ->> v_code)::integer, 0) + 1);
    end if;
  end loop;

  foreach v_id in array v_live loop
    select count(*) into v_feeds from public.chat_feeds where message_id = v_id;
    begin
      perform realtime.send(jsonb_build_object('id', v_id, 'feeds', v_feeds), 'feed',
                            'nest:' || (select m.nest_id from public.chat_messages m where m.id = v_id), true);
    exception when others then
      null; -- 알림이 실패해도 모이는 남아요
    end;
  end loop;
  return jsonb_build_object('ok', true, 'inserted', v_done, 'skipped', v_skip);
end;
$$;

-- 하트: [{nest_id, user_id, at?}]
-- set_nest_like()와 같은 검사(둥지마다 한 사람 1번 · 닫힌 둥지도 됨 · 1분에 30번). 연 때보다 앞선 시각은 받지 않아요.
create function public.crowd_like(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row  jsonb;
  v_nest public.nests%rowtype;
  v_nid  bigint;
  v_user uuid;
  v_at   timestamptz;
  v_code text;
  v_done integer := 0;
  v_skip jsonb := '{}'::jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_rows');
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    return jsonb_build_object('ok', false, 'code', 'too_many_rows');
  end if;

  for v_row in select e.value from jsonb_array_elements(p_rows) as e(value) loop
    v_nid  := (v_row ->> 'nest_id')::bigint;
    v_user := (v_row ->> 'user_id')::uuid;
    v_at   := coalesce((v_row ->> 'at')::timestamptz, now());
    if v_nest.id is distinct from v_nid then
      select * into v_nest from public.nests where id = v_nid;
    end if;

    v_code := case
      when not exists (select 1 from public.crowd_users c where c.user_id = v_user) then 'not_crowd'
      when v_nest.id is null then 'no_nest'
      when v_at > now() then 'future'
      when v_at < v_nest.opened_at then 'before_open'
      when (select count(*) from public.nest_likes l
             where l.user_id = v_user
               and l.created_at > v_at - interval '1 minute' and l.created_at <= v_at) >= 30 then 'too_many'
    end;

    if v_code is null then
      insert into public.nest_likes (nest_id, user_id, created_at)
      values (v_nid, v_user, v_at)
      on conflict (nest_id, user_id) do nothing;
      if found then
        v_done := v_done + 1;
      else
        v_code := 'already';
      end if;
    end if;
    if v_code is not null then
      v_skip := v_skip || jsonb_build_object(v_code, coalesce((v_skip ->> v_code)::integer, 0) + 1);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'inserted', v_done, 'skipped', v_skip);
end;
$$;

-- 스크랩: [{nest_id, user_id, at?}]. set_nest_scrap()과 같은 검사, 그 밖에는 crowd_like()와 같아요.
create function public.crowd_scrap(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row  jsonb;
  v_nest public.nests%rowtype;
  v_nid  bigint;
  v_user uuid;
  v_at   timestamptz;
  v_code text;
  v_done integer := 0;
  v_skip jsonb := '{}'::jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_rows');
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    return jsonb_build_object('ok', false, 'code', 'too_many_rows');
  end if;

  for v_row in select e.value from jsonb_array_elements(p_rows) as e(value) loop
    v_nid  := (v_row ->> 'nest_id')::bigint;
    v_user := (v_row ->> 'user_id')::uuid;
    v_at   := coalesce((v_row ->> 'at')::timestamptz, now());
    if v_nest.id is distinct from v_nid then
      select * into v_nest from public.nests where id = v_nid;
    end if;

    v_code := case
      when not exists (select 1 from public.crowd_users c where c.user_id = v_user) then 'not_crowd'
      when v_nest.id is null then 'no_nest'
      when v_at > now() then 'future'
      when v_at < v_nest.opened_at then 'before_open'
      when (select count(*) from public.nest_scraps s
             where s.user_id = v_user
               and s.created_at > v_at - interval '1 minute' and s.created_at <= v_at) >= 30 then 'too_many'
    end;

    if v_code is null then
      insert into public.nest_scraps (nest_id, user_id, created_at)
      values (v_nid, v_user, v_at)
      on conflict (nest_id, user_id) do nothing;
      if found then
        v_done := v_done + 1;
      else
        v_code := 'already';
      end if;
    end if;
    if v_code is not null then
      v_skip := v_skip || jsonb_build_object(v_code, coalesce((v_skip ->> v_code)::integer, 0) + 1);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'inserted', v_done, 'skipped', v_skip);
end;
$$;

-- 닫힌 둥지의 지난 채팅: [{nest_id, user_id, body, at}] (5절)
-- 이미 닫힌 둥지에만, 둥지가 열려 있던 시각(at, 꼭 줘요)으로 보이는 채팅(shown)을 넣어요. 벌점 · 조치는 없어요.
-- 닫힌 둥지의 채팅은 화면에 보이지 않아요(DB 변경 31번). 참여자 수와 모이 수를 SQL이 세는 근거라서 넣어요.
-- 돌려주는 ids는 p_rows와 같은 순서의 채팅 번호예요(건너뛴 줄은 null). 모이를 줄 때 써요.
create function public.crowd_past_chat(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row  jsonb;
  v_nest public.nests%rowtype;
  v_nid  bigint;
  v_user uuid;
  v_body text;
  v_at   timestamptz;
  v_code text;
  v_id   bigint;
  v_ids  jsonb := '[]'::jsonb;
  v_done integer := 0;
  v_skip jsonb := '{}'::jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_rows');
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    return jsonb_build_object('ok', false, 'code', 'too_many_rows');
  end if;

  for v_row in select e.value from jsonb_array_elements(p_rows) with ordinality as e(value, n) order by e.n loop
    v_nid  := (v_row ->> 'nest_id')::bigint;
    v_user := (v_row ->> 'user_id')::uuid;
    v_body := btrim(coalesce(v_row ->> 'body', ''));
    v_at   := (v_row ->> 'at')::timestamptz;
    v_id   := null;
    if v_nest.id is distinct from v_nid then
      select * into v_nest from public.nests where id = v_nid;
    end if;

    v_code := case
      when not exists (select 1 from public.crowd_users c where c.user_id = v_user) then 'not_crowd'
      when v_nest.id is null then 'no_nest'
      when v_nest.closed_at is null and v_nest.closes_at > now() then 'not_closed'
      when v_at is null then 'no_time'
      when v_at > now() then 'future'
      when v_at < v_nest.opened_at or v_at >= least(v_nest.closes_at, v_nest.closed_at) then 'not_open'
      when char_length(v_body) not between 1 and 500 then 'bad_body'
    end;

    if v_code is null then
      insert into public.chat_messages (nest_id, user_id, body, shown_body, state, created_at)
      values (v_nid, v_user, v_body, v_body, 'shown', v_at)
      returning id into v_id;
      v_done := v_done + 1;
    else
      v_skip := v_skip || jsonb_build_object(v_code, coalesce((v_skip ->> v_code)::integer, 0) + 1);
    end if;
    v_ids := v_ids || coalesce(to_jsonb(v_id), 'null'::jsonb);
  end loop;
  return jsonb_build_object('ok', true, 'inserted', v_done, 'skipped', v_skip, 'ids', v_ids);
end;
$$;

-- 종목방 글: [{stock_id, user_id, body, at?}] (7절). 글은 200자까지.
create function public.crowd_room_chat(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   jsonb;
  v_stock text;
  v_user  uuid;
  v_body  text;
  v_at    timestamptz;
  v_code  text;
  v_done  integer := 0;
  v_skip  jsonb := '{}'::jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_rows');
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    return jsonb_build_object('ok', false, 'code', 'too_many_rows');
  end if;

  for v_row in select e.value from jsonb_array_elements(p_rows) as e(value) loop
    v_stock := v_row ->> 'stock_id';
    v_user  := (v_row ->> 'user_id')::uuid;
    v_body  := btrim(coalesce(v_row ->> 'body', ''));
    v_at    := coalesce((v_row ->> 'at')::timestamptz, now());

    v_code := case
      when not exists (select 1 from public.crowd_users c where c.user_id = v_user) then 'not_crowd'
      when not exists (select 1 from public.stocks s where s.id = v_stock) then 'no_stock'
      when v_at > now() then 'future'
      when char_length(v_body) not between 1 and 200 then 'bad_body'
    end;

    if v_code is null then
      insert into public.stock_room_lines (stock_id, user_id, body, created_at)
      values (v_stock, v_user, v_body, v_at);
      v_done := v_done + 1;
    else
      v_skip := v_skip || jsonb_build_object(v_code, coalesce((v_skip ->> v_code)::integer, 0) + 1);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'inserted', v_done, 'skipped', v_skip);
end;
$$;

-- 신고(4절 폭주 장면에서 고르는 장면): [{message_id, user_id}]. 지금 시각으로만 넣어요.
-- report_chat()과 같은 검사(열린 둥지 · 내 채팅 · 가린 채팅 안 됨 · 한 글에 한 사람 1번 · 10분에 10번)를 하고,
-- 넣을 때마다 mute_by_reports()를 불러요(다른 이용자 3명이 신고하면 글쓴이 5분 채팅 금지, DB 변경 29번).
-- 가상 이용자의 글만 신고해요. 실제 이용자가 가상 신고로 조치를 받지 않게 하려는 거예요.
create function public.crowd_report(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row  jsonb;
  v_msg  public.chat_messages%rowtype;
  v_nest public.nests%rowtype;
  v_mid  bigint;
  v_user uuid;
  v_code text;
  v_done integer := 0;
  v_skip jsonb := '{}'::jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'bad_rows');
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    return jsonb_build_object('ok', false, 'code', 'too_many_rows');
  end if;

  for v_row in select e.value from jsonb_array_elements(p_rows) as e(value) loop
    v_mid  := (v_row ->> 'message_id')::bigint;
    v_user := (v_row ->> 'user_id')::uuid;
    if v_msg.id is distinct from v_mid then
      select * into v_msg from public.chat_messages where id = v_mid;
    end if;
    if v_msg.id is not null and v_nest.id is distinct from v_msg.nest_id then
      select * into v_nest from public.nests where id = v_msg.nest_id;
    end if;

    v_code := case
      when not exists (select 1 from public.crowd_users c where c.user_id = v_user) then 'not_crowd'
      when v_msg.id is null then 'no_message'
      when not exists (select 1 from public.crowd_users c where c.user_id = v_msg.user_id) then 'not_crowd_message'
      when v_nest.closed_at is not null or v_nest.closes_at <= now() then 'closed'
      when v_msg.user_id = v_user then 'own_message'
      when v_msg.state in ('hidden', 'blocked') then 'already_hidden'
      when exists (select 1 from public.chat_reports r
                    where r.message_id = v_mid and r.user_id = v_user) then 'already'
      when (select count(*) from public.chat_reports r
             where r.user_id = v_user and r.created_at > now() - interval '10 minutes') >= 10 then 'too_many'
    end;

    if v_code is null then
      insert into public.chat_reports (message_id, nest_id, user_id)
      values (v_mid, v_msg.nest_id, v_user)
      on conflict (message_id, user_id) do nothing;
      if found then
        v_done := v_done + 1;
        perform public.mute_by_reports(v_mid);
      else
        v_code := 'already';
      end if;
    end if;
    if v_code is not null then
      v_skip := v_skip || jsonb_build_object(v_code, coalesce((v_skip ->> v_code)::integer, 0) + 1);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'inserted', v_done, 'skipped', v_skip);
end;
$$;

-- 채운 양 보기: 둥지마다 가상 이용자의 투표 · 채팅 · 모이 · 하트 · 스크랩 줄 수.
-- 채우기 스크립트가 이미 채운 둥지를 건너뛰고, 채운 뒤 결과를 알릴 때 써요.
create function public.crowd_nest_counts(p_nest_ids bigint[])
returns table (nest_id bigint, votes bigint, chats bigint, feeds bigint, likes bigint, scraps bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id,
         (select count(*) from public.votes v
            join public.crowd_users c on c.user_id = v.user_id where v.nest_id = n.id),
         (select count(*) from public.chat_messages m
            join public.crowd_users c on c.user_id = m.user_id where m.nest_id = n.id),
         (select count(*) from public.chat_feeds f
            join public.crowd_users c on c.user_id = f.user_id where f.nest_id = n.id),
         (select count(*) from public.nest_likes l
            join public.crowd_users c on c.user_id = l.user_id where l.nest_id = n.id),
         (select count(*) from public.nest_scraps s
            join public.crowd_users c on c.user_id = s.user_id where s.nest_id = n.id)
    from public.nests n
   where n.id = any (coalesce(p_nest_ids, '{}'::bigint[]));
$$;

revoke execute on function public.crowd_vote(jsonb) from public, anon, authenticated;
revoke execute on function public.crowd_feed(jsonb) from public, anon, authenticated;
revoke execute on function public.crowd_like(jsonb) from public, anon, authenticated;
revoke execute on function public.crowd_scrap(jsonb) from public, anon, authenticated;
revoke execute on function public.crowd_past_chat(jsonb) from public, anon, authenticated;
revoke execute on function public.crowd_room_chat(jsonb) from public, anon, authenticated;
revoke execute on function public.crowd_report(jsonb) from public, anon, authenticated;
revoke execute on function public.crowd_nest_counts(bigint[]) from public, anon, authenticated;
grant execute on function public.crowd_vote(jsonb) to service_role;
grant execute on function public.crowd_feed(jsonb) to service_role;
grant execute on function public.crowd_like(jsonb) to service_role;
grant execute on function public.crowd_scrap(jsonb) to service_role;
grant execute on function public.crowd_past_chat(jsonb) to service_role;
grant execute on function public.crowd_room_chat(jsonb) to service_role;
grant execute on function public.crowd_report(jsonb) to service_role;
grant execute on function public.crowd_nest_counts(bigint[]) to service_role;

-- ── 6 둥지 하나의 수를 한 번에(4절 '10초마다 다시 읽기') ──────────────────
-- 돌려주는 값(둥지가 없으면 null):
--   likes · liked, scraps · scrapped: 하트 · 스크랩 수와 내가 했는지
--   chats · feeds: nest_activity()와 같은 수(전송 차단 글은 빼요)
--   crowd_recent: 최근 5분 안에 이 둥지에서 채팅 · 투표 · 모이 · 하트 · 스크랩을 한 가상 이용자 수.
--     화면의 사람 수 = 지금 들어와 있는 사람(Presence) + crowd_recent(4절). 가상 이용자는 Presence에 들어오지 않아서 겹치지 않아요.
--   tally: vote_tally()와 같은 줄(열린 둥지는 내가 투표한 종목만). 표가 없는 종목은 빼요(화면은 0표로 봐요)
create function public.nest_live_stats(p_nest_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when n.id is null then null else jsonb_build_object(
    'nest_id', n.id,
    'closed', (n.closed_at is not null or n.closes_at <= now()),
    'likes', (select count(*) from public.nest_likes l where l.nest_id = n.id),
    'liked', coalesce(auth.uid() is not null and exists (
               select 1 from public.nest_likes l where l.nest_id = n.id and l.user_id = auth.uid()), false),
    'scraps', (select count(*) from public.nest_scraps s where s.nest_id = n.id),
    'scrapped', coalesce(auth.uid() is not null and exists (
               select 1 from public.nest_scraps s where s.nest_id = n.id and s.user_id = auth.uid()), false),
    'chats', (select count(*) from public.chat_messages m where m.nest_id = n.id and m.state <> 'blocked'),
    'feeds', (select count(*) from public.chat_feeds f where f.nest_id = n.id),
    'crowd_recent', (
      select count(*) from (
        select m.user_id from public.chat_messages m
         where m.nest_id = n.id and m.state <> 'blocked' and m.created_at > now() - interval '5 minutes'
        union
        select v.user_id from public.votes v
         where v.nest_id = n.id and v.created_at > now() - interval '5 minutes'
        union
        select f.user_id from public.chat_feeds f
         where f.nest_id = n.id and f.created_at > now() - interval '5 minutes'
        union
        select l.user_id from public.nest_likes l
         where l.nest_id = n.id and l.created_at > now() - interval '5 minutes'
        union
        select s.user_id from public.nest_scraps s
         where s.nest_id = n.id and s.created_at > now() - interval '5 minutes'
      ) a
      where exists (select 1 from public.crowd_users c where c.user_id = a.user_id)),
    'tally', coalesce((
      select jsonb_agg(jsonb_build_object('stock_id', t.stock_id, 'mine', t.mine,
                                          'up', t.up, 'down', t.down, 'held', t.held)
                       order by t.stock_id)
        from public.vote_tally(n.id) t
       where t.mine is not null or t.up + t.down + t.held > 0), '[]'::jsonb)
  ) end
    from (select 1) one
    left join public.nests n on n.id = p_nest_id;
$$;
revoke execute on function public.nest_live_stats(bigint) from public;
grant execute on function public.nest_live_stats(bigint) to anon, authenticated, service_role;

-- ── 7 남이 받은 조치 안내 줄 ───────────────────────────────────────
-- 누가 채팅 금지 · 채팅 정지를 받으면 지금도 채널 'nest:<id>'의 'sanction' 알림(누구인지 없음)이 가요.
-- 이 함수는 둥지에 들어왔을 때 지난 안내 줄을 다시 그리고, 안내 줄에 걸린 구분을 붙일 때 읽어요
-- (예: '한 이용자가 채팅 금지 10분을 받았어요 · 리딩·외부 유도', 문장 틀은 화면이 가져요. 12/9 석이: 닉네임은 가림).
-- 돌려주는 값: 조치 번호 · 종류 · 분 · 시작 시각, 신고 누적인지(by_reports), 조치를 부른 채팅의 걸린 규칙 이름(hits,
--   화면이 lib/keeper/reasons.ts로 구분 이름으로 바꿔요. '이유 보기'와 같은 정보), 내 조치인지(mine).
-- 닉네임 · 원문 · 벌점은 내보내지 않아요. 닫힌 둥지는 빈 목록(DB 변경 31번과 같아요). 이의제기로 풀린 조치는 빼요.
create function public.nest_sanction_notes(p_nest_id bigint, p_limit integer default 30)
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
            where pe.user_id = s.user_id and pe.nest_id = s.nest_id and pe.created_at <= s.starts_at
            order by pe.created_at desc, pe.id desc
            limit 1) end, '{}'::text[]),
         coalesce(s.user_id = auth.uid(), false)
    from public.sanctions s
    join public.nests n on n.id = s.nest_id
   where s.nest_id = p_nest_id
     and n.closed_at is null and n.closes_at > now()
     and s.appeal_state <> 'accepted'
   order by s.starts_at desc, s.id desc
   limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;
revoke execute on function public.nest_sanction_notes(bigint, integer) from public;
grant execute on function public.nest_sanction_notes(bigint, integer) to anon, authenticated, service_role;

-- ── 8 운영자 '판정 현황'에서 가상 채팅 빼기(10절) ──────────────────────
-- 운영자 화면이 chat_messages에서 바로 읽던 칸(상태 · 걸린 규칙 · 판정 시간)을, 가상 이용자의 채팅을 뺀 채로 돌려줘요.
-- 발표의 둥지 지킴이 성능 숫자는 평가 문장으로만 내요(가상 채팅으로 부풀리지 않게).
create function public.operator_judged_chats(p_since timestamptz, p_limit integer default 5000)
returns table (state text, rule_hits text[], judge_ms integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.state, m.rule_hits, m.judge_ms
    from public.chat_messages m
   where m.created_at >= p_since
     and not exists (select 1 from public.crowd_users c where c.user_id = m.user_id)
   order by m.id desc
   limit least(greatest(coalesce(p_limit, 5000), 1), 5000);
$$;
revoke execute on function public.operator_judged_chats(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.operator_judged_chats(timestamptz, integer) to service_role;

-- ── 9 색인 ───────────────────────────────────────────────────────
-- 자동 얼리기(10초마다, 최근 1분)와 nest_live_stats()(최근 5분)가 둥지의 최근 채팅만 읽게 해요.
-- 가상 채팅으로 둥지마다 채팅이 수천 줄이 되어도 둥지 전체를 훑지 않아요.
create index if not exists chat_messages_nest_created_idx on public.chat_messages (nest_id, created_at desc);

-- 종목 시트의 종목방 칸(12/7 석이 요청). 지우는 SQL(drop · truncate · 조건 없는 delete) 없음.
--
-- 돌려주는 값(한 줄):
--   trade_date · close · change_pct: 키움 일봉(prices_daily)의 마지막 거래일 종가와 전 거래일 대비 등락률(%, 소수 둘째 자리).
--     값은 이 함수(SQL)가 계산해요. 일봉이 없는 종목(해외 등)은 비어 있어요.
--   people: 이 둥지 채팅에서 종목 이름을 말한 사람 수(보이는 채팅 · 일부 가린 채팅만, 지운 글 · 가린 채팅 빼고).
--     투표 수는 쓰지 않아요(열린 둥지는 투표하기 전에 남의 표를 보여 주지 않아요).
--   last_*: 그 가운데 가장 최근 채팅 한 줄(가린 뒤 글만). 없으면 비어 있어요.
-- 종목 이름 찾기는 대소문자를 가리지 않는 단순 포함이에요(가안).

create function public.stock_room_brief(p_nest_id bigint, p_stock_id text)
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
  with s as (
    select lower(name) as name from public.stocks where id = p_stock_id
  ),
  px as (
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
  talk as (
    select m.id, m.user_id, m.shown_body, m.created_at, m.edited_at, m.state
      from public.chat_messages m, s
     where m.nest_id = p_nest_id
       and m.state in ('shown', 'partly_masked')
       and m.deleted_at is null
       and m.shown_body is not null
       and length(s.name) > 0
       and position(s.name in lower(m.shown_body)) > 0
  ),
  last_talk as (
    select t.id, p.nickname, t.shown_body, t.created_at, t.edited_at
      from talk t join public.profiles p on p.id = t.user_id
     order by t.id desc limit 1
  )
  select lp.trade_date, lp.close, lp.change_pct,
         (select count(distinct user_id) from talk),
         lt.id, lt.nickname, lt.shown_body, lt.created_at, lt.edited_at
    from (select 1) one
    left join last_px lp on true
    left join last_talk lt on true;
$$;
revoke execute on function public.stock_room_brief(bigint, text) from public;
grant execute on function public.stock_room_brief(bigint, text) to anon, authenticated, service_role;

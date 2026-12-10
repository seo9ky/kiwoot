-- DB 변경 40번: 키움 현재가 중계(12/10 석이 요청)
--
-- 키움은 석이가 IP를 등록한 컴퓨터에서만 불러요(루트 CLAUDE.md 3절 2번). 그래서 그 컴퓨터의 수집 명령
-- (report/kiwoom/quotes.py)이 몇 초마다 키움 주식기본정보(ka10001)의 현재가 · 등락률을 받아 이 표에 넣고,
-- 화면(03 '지금 이 순간' · 04 '실시간 인기 채팅방' · 종목 채팅방)은 live_quotes()로 읽어요.
-- 값은 키움이 준 것 그대로예요(코드가 계산하지 않아요). 종목마다 한 줄이고 새 값이 오면 덮어써요.
--
-- 지우는 SQL(drop · truncate · 조건 없는 delete)은 없어요.

create table public.live_quotes (
  stock_id   text        primary key references public.stocks (id),
  price      numeric     not null check (price >= 0),
  change_pct numeric,
  quoted_at  timestamptz not null default now()
);
alter table public.live_quotes enable row level security;
comment on table public.live_quotes is
  '키움 현재가 중계(12/10). 석이 컴퓨터의 report/kiwoom/quotes.py가 넣고, 화면은 live_quotes()로만 읽어요';
comment on column public.live_quotes.price is '현재가(원, 키움 ka10001 cur_prc의 부호를 뗀 값)';
comment on column public.live_quotes.change_pct is '전일 대비 등락률(%, 키움 ka10001 flu_rt 그대로)';
comment on column public.live_quotes.quoted_at is '수집 명령이 키움에서 받은 시각';
-- 정책을 두지 않아요(화면은 아래 함수로만 읽어요). 넣기 · 고치기는 비밀 키(수집 명령)만.
grant select, insert, update on table public.live_quotes to service_role;

-- 화면 읽기: 종목 id 여러 개(200개까지)의 현재가 · 등락률 · 받은 시각.
create function public.live_quotes(p_stock_ids text[])
returns table (stock_id text, price numeric, change_pct numeric, quoted_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select q.stock_id, q.price, q.change_pct, q.quoted_at
    from public.live_quotes q
   where q.stock_id = any ((coalesce(p_stock_ids, '{}'::text[]))[1:200]);
$$;
revoke execute on function public.live_quotes(text[]) from public;
grant execute on function public.live_quotes(text[]) to anon, authenticated, service_role;

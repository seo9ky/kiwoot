-- 기준 데이터: 섹터, 시장, 종목, 종목 일봉, 지수 일봉 (노션 개발 페이지 15절 '가')
-- 미리 넣고, 시연 중에는 읽기만 해요. 누구나 읽고, 쓰기는 서버(service role)만 해요.
-- 데이터는 supabase/seed/reference_data.sql (report/data/reference/의 섹터 DB에서 만든 것)

create table public.sectors (
  id          text primary key check (id ~ '^N[0-9]{2}$'),
  group_name  text not null,          -- 묶음 (IT, 산업, 소비 …)
  name        text not null unique,
  description text not null           -- 뜻
);
comment on table public.sectors is '섹터 62개. 섹터 DB v12의 ''섹터'' 시트';

create table public.markets (
  kiwoom_market text primary key,     -- 코스피, 코스닥, NASDAQ …
  country       text not null check (country in ('KR', 'US')),
  index_code    text,                 -- 짝이 되는 지수. 모르면 비워 둬요
  time_zone     text not null,
  close_time    time not null
);
comment on table public.markets is '키움 시장 9개와 짝이 되는 지수';

create table public.stocks (
  id              text primary key,   -- 섹터 DB의 종목 ID (U0001, K0001 …)
  market          text not null check (market in ('국내', '해외')),
  name            text not null,
  kiwoom_code     text not null unique,
  kiwoom_market   text not null references public.markets (kiwoom_market),
  sector_id       text not null references public.sectors (id),
  market_cap      numeric check (market_cap >= 0),  -- 키움 시가총액. 받기 전에는 비어 있어요
  market_cap_date date
);
comment on table public.stocks is '종목 1,505개. 섹터 DB v12의 ''종목'' 시트(stocks.csv)';
create index stocks_sector_id_idx on public.stocks (sector_id);

create table public.prices_daily (
  stock_id   text not null references public.stocks (id),
  trade_date date not null,
  open       numeric,
  high       numeric,
  low        numeric,
  close      numeric not null,
  volume     bigint,
  primary key (stock_id, trade_date)
);
comment on table public.prices_daily is '종목 일봉(수정주가). 키움 수집 파일';

create table public.index_daily (
  index_code text not null,
  trade_date date not null,
  close      numeric not null,
  primary key (index_code, trade_date)
);
comment on table public.index_daily is '지수 일봉. 거래일 달력도 여기서 뽑아요';

-- 권한: 누구나 읽기만
alter table public.sectors      enable row level security;
alter table public.markets      enable row level security;
alter table public.stocks       enable row level security;
alter table public.prices_daily enable row level security;
alter table public.index_daily  enable row level security;

create policy "누구나 읽기" on public.sectors      for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.markets      for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.stocks       for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.prices_daily for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.index_daily  for select to anon, authenticated using (true);

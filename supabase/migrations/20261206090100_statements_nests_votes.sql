-- 발언과 근거, 둥지, 이용자와 참여 (노션 개발 페이지 15절 '나'·'다'·'라' 1차, 21절 유형 라벨)
-- statements의 칸은 팀 발언 파일을 정리(이슈 #3)한 뒤 새 migration으로 맞춰요. 지금은 알려진 칸만 둬요.
-- 유형 값 목록은 report/CLAUDE.md의 초안을 따라요(실제 발언을 보고 바뀔 수 있음).

-- ── 나. 발언과 근거 ─────────────────────────────────────────

create table public.statements (
  id            bigint generated always as identity primary key,
  source        text not null check (source in ('x', 'policy_kr', 'policy_us')),
  source_ref    text not null,                 -- 원본 파일에서의 번호나 주소
  speaker       text,                          -- 원문에 적힌 말한 쪽(표시용)
  actor         text check (actor in ('kr_gov', 'us_gov')),  -- 유형: 인물
  topic         text check (topic in ('trade', 'subsidy_tax', 'reg_tighten', 'reg_ease',
                                      'public_invest', 'finance', 'security', 'other')),  -- 유형: 주제
  stage         text check (stage in ('mention', 'plan', 'confirmed', 'in_effect')),     -- 유형: 단계
  published_at  timestamptz not null,
  original_text text not null,
  korean_text   text,
  title         text,
  one_line      text,                          -- 한 줄 요약
  url           text,
  role          text not null default 'base' check (role in ('base', 'replay')),  -- 근거 / 시연 후보
  unique (source, source_ref)
);
create index statements_type_idx on public.statements (topic, actor, stage, published_at);

create table public.statement_sectors (
  statement_id bigint not null references public.statements (id) on delete cascade,
  sector_id    text   not null references public.sectors (id),
  direction    text   check (direction in ('support', 'burden', 'neutral')),  -- 유형: 방향(발언과 섹터의 짝마다)
  labeled_by   text   not null check (labeled_by in ('llm', 'human', 'model')),
  primary key (statement_id, sector_id)
);
create index statement_sectors_lookup_idx on public.statement_sectors (sector_id, direction);

create table public.reactions (
  statement_id bigint not null references public.statements (id) on delete cascade,
  stock_id     text   not null references public.stocks (id),
  base_date    date,                           -- 기준일
  car2         numeric,                        -- 2일 누적 초과수익률. 계산에만 쓰고 화면에 내지 않아요
  sigma        numeric,
  est_days     integer,                        -- 추정 구간에 남은 거래일
  verdict      text not null check (verdict in ('up', 'down', 'none', 'insufficient', 'excluded')),
  primary key (statement_id, stock_id)
);
create index reactions_stock_idx on public.reactions (stock_id, verdict);

-- ── 다. 둥지 ─────────────────────────────────────────────────

create table public.nests (
  id           bigint generated always as identity primary key,
  statement_id bigint not null unique references public.statements (id),
  opened_at    timestamptz not null,
  closes_at    timestamptz not null,
  closed_at    timestamptz,
  title        text not null,
  one_line     text,
  post_body    text,                           -- 키무새 게시물(정해 둔 문장 틀로만)
  image_path   text,
  check (closes_at > opened_at)
);

create table public.nest_sectors (
  nest_id     bigint not null references public.nests (id) on delete cascade,
  sector_id   text   not null references public.sectors (id),
  sort_no     smallint not null default 0,
  match_level smallint check (match_level in (0, 1, 2)),  -- 몇 번째에서 찾았나. 비어 있으면 '근거 부족'
  primary key (nest_id, sector_id)
);

create table public.nest_similar (
  nest_id      bigint not null references public.nests (id) on delete cascade,
  sector_id    text   not null references public.sectors (id),
  statement_id bigint not null references public.statements (id),
  rank_no      smallint not null,
  primary key (nest_id, sector_id, statement_id)
);

-- 종목별 신호: 건수 칸만 둬요(점수·확률 칸 없음). 투표(votes)를 읽지 않아요.
create table public.nest_signals (
  nest_id    bigint  not null references public.nests (id) on delete cascade,
  stock_id   text    not null references public.stocks (id),
  cases      integer not null check (cases >= 0),        -- 판정이 나온 유사 발언 수
  up_count   integer not null check (up_count >= 0),
  down_count integer not null check (down_count >= 0),
  none_count integer not null check (none_count >= 0),
  primary key (nest_id, stock_id),
  check (cases = up_count + down_count + none_count)
);

-- ── 라. 이용자와 참여 ────────────────────────────────────────

-- 이용자의 성향을 담는 칸을 두지 않아요.
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  nickname      text not null unique,
  account_label text,                          -- 가짜 계좌 표시(시연용)
  is_operator   boolean not null default false
);

create table public.holdings (
  user_id  uuid    not null references public.profiles (id) on delete cascade,
  stock_id text    not null references public.stocks (id),
  quantity numeric not null check (quantity > 0),
  primary key (user_id, stock_id)
);
comment on table public.holdings is '가상 보유 종목(시연용)';

-- 종목마다 1표: 기본 키가 (둥지, 종목, 사람)
create table public.votes (
  nest_id    bigint not null references public.nests (id) on delete cascade,
  stock_id   text   not null references public.stocks (id),
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  direction  text   not null check (direction in ('up', 'down')),
  created_at timestamptz not null default now(),
  primary key (nest_id, stock_id, user_id)
);

-- ── 권한 ─────────────────────────────────────────────────────

alter table public.statements        enable row level security;
alter table public.statement_sectors enable row level security;
alter table public.reactions         enable row level security;
alter table public.nests             enable row level security;
alter table public.nest_sectors      enable row level security;
alter table public.nest_similar      enable row level security;
alter table public.nest_signals      enable row level security;
alter table public.profiles          enable row level security;
alter table public.holdings          enable row level security;
alter table public.votes             enable row level security;

-- 발언과 둥지: 누구나 읽고, 쓰기는 서버만
create policy "누구나 읽기" on public.statements        for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.statement_sectors for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.nests             for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.nest_sectors      for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.nest_similar      for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.nest_signals      for select to anon, authenticated using (true);
-- reactions는 정책을 두지 않아요: 서버만 읽어요(car2 같은 계산 값을 화면에 내지 않음)

-- 프로필: 닉네임은 모두 보고, 고치기는 본인만
create policy "누구나 읽기" on public.profiles for select to anon, authenticated using (true);
create policy "본인만 고치기" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 보유 종목: 본인 것만 읽기
create policy "본인만 읽기" on public.holdings for select to authenticated
  using (user_id = (select auth.uid()));

-- 투표: 본인 것만 읽고, 본인 이름으로만 넣기. 둥지가 열려 있는지는 시연용 시계를 만든 뒤 넣기 함수에서 확인해요.
-- 다른 사람의 투표 비율은 '내가 투표한 종목만 돌려주는 함수'로 읽어요(2차).
create policy "본인만 읽기" on public.votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "본인만 넣기" on public.votes for insert to authenticated
  with check (user_id = (select auth.uid()));

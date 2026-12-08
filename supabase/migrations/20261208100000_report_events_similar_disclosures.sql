-- 둥지 리포트: 12/8 고친 기획서(04 Data · 05 Technology)를 따라가는 구조.
--   1) 발언: 새 출처(트루스소셜), 날짜만 아는 자료 표시, 이벤트 묶음, 주가 영향 판별
--   2) 비슷한 발언 찾기: 임베딩(BGE-M3, pgvector) → 문맥 유사도(BERTScore) → 언어 모델 확인
--   3) 공시: DART · SEC 공시와, 둥지 종목마다 발언 전 가장 최근 공시 하나
--   4) 둥지 리포트 글(언어 모델이 쓰고, 숫자는 코드가 준 것만)
--
-- 이 파일의 SQL: 제약 조건 두 개를 바꿔 끼우려고 'drop constraint'가 있어요. 데이터는 지우지 않아요.
-- drop table · truncate · 조건 없는 delete 없음.
-- 확장(extension) 하나를 켜요: vector(pgvector). Supabase 대시보드 Database → Extensions에서도 보여요.
-- 가안: 12/8 석이 확인 전. 루트 CLAUDE.md 4절('건수로만', '정해 둔 문장 틀')과 닿는 곳은 4)예요.

-- ── 1) 발언 ──────────────────────────────────────────────────────

alter table public.statements drop constraint statements_source_check;
alter table public.statements add constraint statements_source_check
  check (source in ('x', 'truth', 'policy_kr', 'policy_us'));

alter table public.statements
  add column time_precision  text not null default 'time' check (time_precision in ('time', 'date')),
  add column event_id        bigint references public.statements (id),
  add column market_relevant boolean;
comment on column public.statements.time_precision is
  'time: 게시 시각을 앎 / date: 날짜만 앎(미국 정책 자료). date면 published_at은 그날 미국 동부 정오로 넣어요';
comment on column public.statements.event_id is
  '같은 일을 다룬 발언 묶음의 대표 발언 id(가장 먼저 나온 것). 대표는 자기 id. 혼자인 발언은 비어 있어요(report/events.py)';
comment on column public.statements.market_relevant is
  '분류 1단계: 주가에 영향을 줄 만한 내용인가(언어 모델). 비어 있으면 12/8 전에 분류한 발언';
create index statements_event_idx on public.statements (event_id);

-- ── 2) 비슷한 발언 찾기 ──────────────────────────────────────────

create extension if not exists vector with schema extensions;

-- 발언마다 임베딩 하나. 화면은 읽지 않아요(정책 없음 = 서버만).
create table public.statement_embeddings (
  statement_id bigint primary key references public.statements (id) on delete cascade,
  model        text not null,                       -- 예: BAAI/bge-m3
  text_hash    text not null,                       -- 임베딩한 글의 지문. 글이 바뀌면 다시 만들어요
  embedding    extensions.vector(1024) not null,
  created_at   timestamptz not null default now()
);
comment on table public.statement_embeddings is '발언 임베딩(BGE-M3, 1024차원). report/embed.py가 채워요';

-- 섹터마다 '의미로 찾음'을 match_level 4로 적어요(0~3은 유형 라벨로 찾은 것).
alter table public.nest_sectors drop constraint nest_sectors_match_level_check;
alter table public.nest_sectors add constraint nest_sectors_match_level_check check (match_level in (0, 1, 2, 3, 4));
comment on column public.nest_sectors.match_level is
  '어떻게 찾았나: 0 섹터·주제·방향·단계·인물 / 1 단계 넓힘 / 2 인물 넓힘 / 3 주제 넓힘(섹터·방향만) / '
  '4 의미로 찾음(임베딩 → 문맥 유사도 → 언어 모델 확인). 비어 있으면 근거 부족';

-- 찾은 결과: 대상 발언·섹터마다 비슷한 과거 발언. 유사도 값은 고르는 데만 쓰고 화면에 내지 않아요(정책 없음).
create table public.statement_similar (
  statement_id bigint   not null references public.statements (id) on delete cascade,
  sector_id    text     not null references public.sectors (id),
  similar_id   bigint   not null references public.statements (id) on delete cascade,
  rank_no      smallint not null,
  cosine       numeric  not null,                   -- 1단계: 임베딩 코사인 유사도
  bertscore    numeric,                             -- 2단계: BERTScore F1
  verified     boolean  not null,                   -- 3단계: 언어 모델이 정책 대상·방향이 같다고 봄
  primary key (statement_id, sector_id, similar_id),
  check (statement_id <> similar_id)
);
create index statement_similar_similar_idx on public.statement_similar (similar_id);

-- 찾아 본 기록: 결과가 0건이어도 '찾아 봤다'가 남아야 유형 라벨 방식으로 되돌아가지 않아요.
create table public.statement_similar_runs (
  statement_id bigint  not null references public.statements (id) on delete cascade,
  sector_id    text    not null references public.sectors (id),
  searched_at  timestamptz not null default now(),
  candidates   integer not null check (candidates >= 0),  -- 1단계 뒤
  reranked     integer not null check (reranked >= 0),    -- 2단계 뒤
  kept         integer not null check (kept >= 0),        -- 3단계 뒤
  embed_model  text    not null,
  score_model  text    not null,
  llm_model    text    not null,
  primary key (statement_id, sector_id)
);

-- 1단계 후보: 대상 발언보다 먼저 나온 근거용 발언 가운데, 같은 섹터가 붙었고 이벤트 대표인 것을
-- 코사인 유사도가 높은 순서로. 기준일(거래일) 비교는 달력이 필요해 파이썬이 한 번 더 걸러요.
create function public.similar_candidates(p_statement_id bigint, p_sector_id text, p_limit integer default 50)
returns table (statement_id bigint, cosine double precision)
language sql
stable
security definer
set search_path = ''
as $$
  select e.statement_id,
         1 - (e.embedding operator(extensions.<=>) t.embedding) as cosine
    from public.statement_embeddings t
    join public.statements ts on ts.id = t.statement_id
    join public.statement_embeddings e on e.statement_id <> t.statement_id and e.model = t.model
    join public.statements s on s.id = e.statement_id
   where t.statement_id = p_statement_id
     and s.role = 'base'
     and s.published_at < ts.published_at
     and (s.event_id is null or s.event_id = s.id)
     and (ts.event_id is null or s.event_id is distinct from ts.event_id)
     and exists (select 1 from public.statement_sectors x
                  where x.statement_id = s.id and x.sector_id = p_sector_id)
   order by e.embedding operator(extensions.<=>) t.embedding
   limit least(greatest(p_limit, 1), 200);
$$;
revoke execute on function public.similar_candidates(bigint, text, integer) from public;
grant execute on function public.similar_candidates(bigint, text, integer) to service_role;

-- ── 3) 공시 ──────────────────────────────────────────────────────

-- 원문 글은 DB에 두지 않아요(무료 요금제 0.5GB). 해석할 때만 받아요.
create table public.disclosures (
  id             bigint generated always as identity primary key,
  source         text not null check (source in ('dart', 'sec')),
  source_ref     text not null,                     -- DART 접수번호 / SEC accession number
  stock_id       text not null references public.stocks (id),
  disclosed_at   timestamptz not null,
  time_precision text not null default 'time' check (time_precision in ('time', 'date')),
  kind           text not null,                     -- 공시 유형(코드가 제목·항목 번호로 정해요)
  title          text not null,
  url            text not null check (url ~ '^https://'),
  is_correction  boolean not null default false,
  summary        text check (char_length(summary) <= 600),  -- AI 해석 2~3줄. 호재·악재 판정, 매매 의견 없음
  summary_model  text,
  summarized_at  timestamptz,
  unique (source, source_ref)
);
comment on table public.disclosures is
  '공시(DART 주요사항·거래소공시, SEC 8-K). time_precision이 date면 disclosed_at은 그날 그 시장 시간대의 0시';
create index disclosures_stock_idx on public.disclosures (stock_id, disclosed_at desc);

-- 둥지 종목마다 발언 전 가장 최근 공시 하나. 같은 날이면 '동시 공시'.
create table public.nest_disclosures (
  nest_id       bigint  not null references public.nests (id) on delete cascade,
  stock_id      text    not null references public.stocks (id),
  disclosure_id bigint  not null references public.disclosures (id) on delete cascade,
  relation      text    not null check (relation in ('before', 'same_day')),
  gap_days      integer not null check (gap_days >= 0),   -- 발언 날짜 − 공시 날짜(그 시장 날짜)
  gap_minutes   integer check (gap_minutes >= 0),         -- 둘 다 시각을 알 때만(발언 시각 − 공시 시각)
  primary key (nest_id, stock_id)
);
create index nest_disclosures_disclosure_idx on public.nest_disclosures (disclosure_id);

-- ── 4) 둥지 리포트 글 ────────────────────────────────────────────

-- 언어 모델이 쓴 글. 글에 나오는 숫자는 facts(코드가 계산한 값)에 있는 것만 통과시켜요(report/brief.py).
create table public.nest_briefs (
  nest_id    bigint primary key references public.nests (id) on delete cascade,
  body       text  not null check (char_length(body) between 1 and 4000),
  facts      jsonb not null,
  model      text  not null,
  created_at timestamptz not null default now()
);
comment on table public.nest_briefs is
  '둥지 리포트 글(AI 요약). 예측·추천·확률·점수 없음. 숫자는 facts에 있는 값만. 화면에는 ''AI 요약'' 표시를 같이 둬요';

-- ── 권한 ─────────────────────────────────────────────────────────

alter table public.statement_embeddings   enable row level security;
alter table public.statement_similar      enable row level security;
alter table public.statement_similar_runs enable row level security;
alter table public.disclosures            enable row level security;
alter table public.nest_disclosures       enable row level security;
alter table public.nest_briefs            enable row level security;

-- 화면이 읽는 것: 공시, 둥지에 붙은 공시, 둥지 리포트 글
create policy "누구나 읽기" on public.disclosures      for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.nest_disclosures for select to anon, authenticated using (true);
create policy "누구나 읽기" on public.nest_briefs      for select to anon, authenticated using (true);
grant select on table public.disclosures, public.nest_disclosures, public.nest_briefs to anon, authenticated;
-- 임베딩 · 유사도 표는 정책을 두지 않아요: 서버만 읽어요.

-- 리포트 적재(비밀 키 = service_role): 읽기·넣기·고치기
grant select, insert, update on
  public.statement_embeddings,
  public.statement_similar,
  public.statement_similar_runs,
  public.disclosures,
  public.nest_disclosures,
  public.nest_briefs
to service_role;
-- 다시 계산할 때 지난 줄을 지워요. 코드는 늘 발언 id · 둥지 id 조건을 붙여요(조건 없는 delete는 코드가 막아요).
grant delete on public.statement_similar, public.nest_disclosures to service_role;
grant usage, select on all sequences in schema public to service_role;

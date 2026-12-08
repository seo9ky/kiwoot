-- 발언 · 공시 수집 넓히기(12/8 석이 요청). report/collect/의 새 수집기가 넣어요(비밀 키 = service_role).
--   발언(statements): 정책브리핑(source 'policy_kr', 이미 있음) · GovInfo(source 'policy_us', 이미 있음)
--                     · 트루스소셜(source 'truth', 이 파일에서 더함)
--   공시(disclosures, 이 파일에서 만듦): DART(source 'dart') · SEC 8-K(source 'sec')
-- 공시는 발언이 아니라 회사가 낸 사실 기록이라 따로 둬요. 둥지 열기 · 반응 판정 · 신호 계산에 쓰지 않아요.
-- 종목에 이어지는 공시만 넣어요(우리 종목 1,505개의 키움 코드와 맞는 것만, stock_id).
--
-- 이 파일의 SQL: statements의 source 제약을 바꿔 끼우려고 'drop constraint'가 있어요. 데이터는 지우지 않아요.
-- drop table · truncate · delete 없음.

-- ── 발언 출처에 트루스소셜 ─────────────────────────────────────
alter table public.statements drop constraint statements_source_check;
alter table public.statements add constraint statements_source_check
  check (source in ('x', 'policy_kr', 'policy_us', 'truth'));

-- ── 공시 ─────────────────────────────────────────────────────
create table public.disclosures (
  id           bigint generated always as identity primary key,
  source       text not null check (source in ('dart', 'sec')),
  source_ref   text not null,                 -- DART 접수번호(rcept_no) · SEC 접수번호(accession number)
  stock_id     text not null references public.stocks (id),
  company      text not null,                 -- 공시에 적힌 회사 이름(표시용)
  title        text not null,                 -- DART 보고서명 · SEC 양식 이름과 항목(예: 8-K Item 2.02)
  items        text[],                        -- SEC 8-K 항목 번호(2.02, 7.01 …). DART는 비어 있어요
  filed_at     timestamptz not null,          -- 접수 시각(DART는 날짜만 주어 그날 0시 한국시간)
  url          text not null check (url like 'https://%'),
  collected_at timestamptz not null default now(),
  unique (source, source_ref)
);
comment on table public.disclosures is '종목 공시(DART · SEC 8-K). 사실만 옮겨요. 신호 · 투표와 서로 읽지 않아요';
create index disclosures_stock_filed_idx on public.disclosures (stock_id, filed_at desc);

alter table public.disclosures enable row level security;
-- 화면에서 읽는 길은 아직 없어요(종목 시트의 '관련 공시'를 만들 때 읽기 정책을 더해요).

-- 수집기(service_role): 읽기 · 넣기 · 고치기. 지우기 권한은 주지 않아요.
grant select, insert, update on public.disclosures to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 둥지 리포트 적재(석이 컴퓨터의 파이썬, 비밀 키 = service_role)가 쓸 권한.
-- 이 프로젝트는 역할에 테이블 권한을 자동으로 주지 않아서(12/6 확인) service_role도 아무 권한이 없었어요.
-- 그래서 x_file.py 넣기가 403(42501)으로 막혔어요.
-- 리포트가 쓰는 테이블만, 읽기·넣기·고치기만 줘요. 지우기(delete) 권한은 주지 않아요.
-- 지우는 SQL 없어요.

-- 기준 데이터: 읽기만
grant select on public.sectors, public.stocks, public.markets to service_role;

-- 발언·주가·반응·둥지 신호: 읽기·넣기·고치기(upsert는 넣기+고치기가 필요해요)
grant select, insert, update on
  public.statements,
  public.statement_sectors,
  public.prices_daily,
  public.index_daily,
  public.reactions,
  public.nests,
  public.nest_sectors,
  public.nest_similar,
  public.nest_signals
to service_role;

-- 자동 번호 칸(identity)에 넣으려면 시퀀스도 필요해요
grant usage, select on all sequences in schema public to service_role;

-- 화면이 테이블을 읽을 수 있게 역할별 권한(GRANT)을 줘요.
-- 12/6 확인: 이 프로젝트는 새 테이블에 anon·authenticated 권한을 자동으로 주지 않아요.
-- RLS 정책이 있어도 GRANT가 없으면 읽기가 모두 거부돼요(화면 '둥지를 불러오지 못했어요').
-- 정책과 같은 범위만 줘요. 줄 단위 범위는 여전히 RLS 정책이 정해요.
-- 지우는 SQL 없어요.

-- 누구나 읽기 정책이 있는 테이블
grant select on table
  public.sectors, public.markets, public.stocks, public.prices_daily, public.index_daily,
  public.statements, public.statement_sectors,
  public.nests, public.nest_sectors, public.nest_similar, public.nest_signals,
  public.profiles
to anon, authenticated;

-- 로그인한 사람만: 본인 보유 종목·투표 읽기, 투표 넣기
grant select on table public.holdings, public.votes to authenticated;
grant insert (nest_id, stock_id, user_id, direction) on table public.votes to authenticated;

-- 본인 닉네임만 고치기(운영자 표시 is_operator는 고칠 수 없게 칸을 좁혀요)
grant update (nickname) on table public.profiles to authenticated;

-- reactions(과거 반응 원자료)는 화면에 주지 않아요. 화면은 nest_signals의 건수만 읽어요.

-- Supabase 점검(12/6)에서 나온 것 정리
-- 1) 색인이 없는 외래 키 8개에 색인
-- 2) public.rls_auto_enable(): Supabase가 만든 '새 테이블에 RLS 자동 켜기' 이벤트 트리거 함수.
--    로그인하지 않은 사람도 실행 권한이 있다는 경고가 떠서 실행 권한을 거둬요.
--    이벤트 트리거(ensure_rls)는 실행 권한과 상관없이 계속 돌아요.

create index if not exists holdings_stock_id_idx        on public.holdings (stock_id);
create index if not exists nest_sectors_sector_id_idx   on public.nest_sectors (sector_id);
create index if not exists nest_signals_stock_id_idx    on public.nest_signals (stock_id);
create index if not exists nest_similar_sector_id_idx   on public.nest_similar (sector_id);
create index if not exists nest_similar_statement_id_idx on public.nest_similar (statement_id);
create index if not exists stocks_kiwoom_market_idx     on public.stocks (kiwoom_market);
create index if not exists votes_stock_id_idx           on public.votes (stock_id);
create index if not exists votes_user_id_idx            on public.votes (user_id);

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;

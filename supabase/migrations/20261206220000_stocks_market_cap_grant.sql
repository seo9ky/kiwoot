-- 둥지 리포트(12/6 석이가 Claude에게 맡김): 종목 줄의 기본 정렬(시가총액순)에 쓸 시가총액을 채워요.
-- 키움 받기(report/kiwoom/market_cap.py, 비밀 키 service_role)가 stocks의 두 칸만 고칠 수 있게 해요.
-- 다른 칸(이름·코드·섹터)은 여전히 고칠 수 없어요. 섹터 DB 파일이 기준이에요.
--
-- 이 파일에는 지우는 SQL이 없어요.

grant update (market_cap, market_cap_date) on public.stocks to service_role;

comment on column public.stocks.market_cap is
  '키움 주식기본정보(ka10001)의 시가총액 칸 mac 값 그대로(단위는 키움 기준, 억원으로 추정). 정렬에만 써요. 받기 전에는 비어 있어요';

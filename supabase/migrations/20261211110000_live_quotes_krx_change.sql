-- 51. 실시간 시세 등락률을 KRX 직전 종가 기준 SQL 계산으로(12/11 석이 요청).
--
-- 12/11 10:18 정규장 대조에서 키움이 준 등락률(flu_rt · 0B 12번)이 11종목 가운데 8종목에서
-- prices_daily 직전 거래일 종가 기준 계산과 0.12∼1.36%p 어긋났어요(기준가가 KRX 종가와 다름. NXT 값으로 추정).
-- 그래서 화면의 등락률은 키움 값 대신 DB가 계산해요:
--   change_pct = round((현재가 ÷ 직전 종가 − 1) × 100, 2)
--   직전 종가 = prices_daily에서 trade_date가 받은 시각(quoted_at)의 한국 날짜보다 앞선 마지막 줄의 close.
--   직전 종가가 없으면 키움 값 그대로예요.
-- live_quotes 표와 수집 명령(report/kiwoom/quotes.py · realtime.py)은 그대로예요. 표에는 키움 값이 남아요.
--
-- - live_quotes(종목 id 목록): 모양은 그대로, change_pct만 위 계산으로 바꿔요(이미 배포된 화면도 바로 이 값을 읽어요).
-- - live_quotes_krx(종목 id 목록): 같은 줄에 base_close(직전 종가)를 더해 줘요. 실시간 채널로 받은 현재가는
--   화면이 이 직전 종가로 같은 식을 써서 등락률을 맞춰요(nest/lib/live-quotes.ts).
-- 지우는 SQL 없어요.

create or replace function public.live_quotes_krx(p_stock_ids text[])
returns table (stock_id text, price numeric, change_pct numeric, quoted_at timestamptz, base_close numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select q.stock_id,
         q.price,
         case when b.close is null or b.close <= 0 then q.change_pct
              else round((q.price / b.close - 1) * 100, 2) end,
         q.quoted_at,
         b.close
    from public.live_quotes q
    left join lateral (
      select d.close
        from public.prices_daily d
       where d.stock_id = q.stock_id
         and d.trade_date < (q.quoted_at at time zone 'Asia/Seoul')::date
       order by d.trade_date desc
       limit 1
    ) b on true
   where q.stock_id = any ((coalesce(p_stock_ids, '{}'::text[]))[1:200]);
$$;
revoke execute on function public.live_quotes_krx(text[]) from public;
grant execute on function public.live_quotes_krx(text[]) to anon, authenticated, service_role;

create or replace function public.live_quotes(p_stock_ids text[])
returns table (stock_id text, price numeric, change_pct numeric, quoted_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select k.stock_id, k.price, k.change_pct, k.quoted_at
    from public.live_quotes_krx(p_stock_ids) k;
$$;
revoke execute on function public.live_quotes(text[]) from public;
grant execute on function public.live_quotes(text[]) to anon, authenticated, service_role;

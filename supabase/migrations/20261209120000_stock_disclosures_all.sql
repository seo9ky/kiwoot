-- 종목 시트 '관련 공시'를 최근 30일 안 공시 모두로(12/9 석이 요청).
-- 예전(30번)은 60일 안에서 새것부터 최대 10개였어요. 기간을 30일로 줄이고, 화면이 칸 안 스크롤로 모두 보여 주게 바뀌어 한도를 1,000(PostgREST 한 번 응답 한도)으로 올려요.
-- 12/9 DB: 종목마다 30일 안 공시는 많게는 147건, 열에 아홉은 10건 이하예요.
-- 돌려주는 모양 · 권한 · 기본값(3)은 그대로예요. create or replace라 지우는 SQL 없음.
create or replace function public.stock_disclosures(p_nest_id bigint, p_stock_id text, p_limit int default 3)
returns table (
  id        bigint,
  source    text,
  title     text,
  items     text[],
  filed_at  timestamptz,
  url       text,
  headline  text,
  summary   text
)
language sql
stable
security definer
set search_path = ''
as $$
  with n as (
    select case
             when closed_at is not null then closed_at
             when closes_at < now() then closes_at
             else now()
           end as upto
      from public.nests where id = p_nest_id
  )
  select d.id, d.source, d.title, d.items, d.filed_at, d.url, d.headline, d.summary
    from public.disclosures d, n
   where d.stock_id = p_stock_id
     and d.filed_at <= n.upto
     and d.filed_at > n.upto - interval '30 days'
   order by d.filed_at desc, d.id desc
   limit least(greatest(coalesce(p_limit, 3), 1), 1000)
$$;

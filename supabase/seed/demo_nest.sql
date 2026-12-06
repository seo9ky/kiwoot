-- [시연용] 화면 확인용 가짜 둥지 1개
-- 실제 발언이 아니에요. 건수도 화면을 확인하려고 넣은 가짜 값이에요(시연용).
-- 실제 발언과 계산 결과가 들어오면 이 둥지는 쓰지 않아요.
-- 종목은 기억으로 적지 않고 stocks 테이블(섹터 DB v12)에서 섹터별로 골라요.
-- 여러 번 돌려도 하나만 생겨요(source_ref 'demo-001').

begin;

insert into public.statements (source, source_ref, speaker, published_at, original_text, korean_text, title, one_line, role)
values ('x', 'demo-001', '[시연용]', now(),
        '[시연용] 화면 확인용 가짜 발언이에요. 실제 발언이 아니에요.',
        '[시연용] 화면 확인용 가짜 발언이에요. 실제 발언이 아니에요.',
        '[시연용] 화면 확인용 둥지',
        '[시연용] 실제 발언이 들어오기 전에 화면을 확인하는 둥지예요.',
        'replay')
on conflict (source, source_ref) do nothing;

insert into public.nests (statement_id, opened_at, closes_at, title, one_line, post_body)
select s.id, now(), now() + interval '24 hours', s.title, s.one_line,
       '[시연용] 키무새 게시물 자리예요.'
from public.statements s
where s.source = 'x' and s.source_ref = 'demo-001'
on conflict (statement_id) do nothing;

-- 관련 섹터 3개: 같은 유형으로 찾음(0) / 단계를 넓혀 찾음(1) / 근거 부족(비움)
insert into public.nest_sectors (nest_id, sector_id, sort_no, match_level)
select n.id, v.sector_id, v.sort_no, v.match_level
from public.nests n
join public.statements s on s.id = n.statement_id and s.source = 'x' and s.source_ref = 'demo-001'
cross join (values ('N01', 1, 0), ('N20', 2, 1), ('N38', 3, null)) as v(sector_id, sort_no, match_level)
on conflict (nest_id, sector_id) do nothing;

-- 종목별 건수(시연용 가짜 값): 근거가 있는 두 섹터에서 국내 종목 4개씩.
-- 섹터마다 마지막 종목은 판정이 나온 사례를 5건 미만으로 둬서 '근거 부족' 줄도 보이게 해요.
insert into public.nest_signals (nest_id, stock_id, cases, up_count, down_count, none_count)
select n.id, k.id,
       x.up + x.down + x.none, x.up, x.down, x.none
from public.nests n
join public.statements s on s.id = n.statement_id and s.source = 'x' and s.source_ref = 'demo-001'
join lateral (
  select st.id, row_number() over (partition by st.sector_id order by st.id) as rn
  from public.stocks st
  where st.sector_id in ('N01', 'N20') and st.market = '국내'
) k on k.rn <= 4
cross join lateral (
  select case k.rn when 1 then 7 when 2 then 3 when 3 then 4 else 1 end as up,
         case k.rn when 1 then 5 when 2 then 6 when 3 then 2 else 1 end as down,
         case k.rn when 1 then 9 when 2 then 4 when 3 then 8 else 1 end as none
) x
on conflict (nest_id, stock_id) do nothing;

commit;

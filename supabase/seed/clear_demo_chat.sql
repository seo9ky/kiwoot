-- !! 지우는 SQL이에요 !!
-- [시연용] 둥지(source_ref 'demo-001')의 채팅·벌점·조치·얼리기 기록만 비워요.
-- 시험 글을 치우거나, 리허설 전에 채팅방을 처음 상태로 돌릴 때 써요.
-- 다른 둥지와 프로필, 투표, 로그인 계정은 건드리지 않아요.
-- 누적 벌점은 사람마다 30일 동안 모든 둥지에서 더해지므로, 이 둥지에서 생긴 벌점을 지우면 그 사람의 누적에서도 빠져요.

begin;

with demo as (
  select n.id
    from public.nests n
    join public.statements s on s.id = n.statement_id
   where s.source = 'x' and s.source_ref = 'demo-001'
)
delete from public.sanctions    where nest_id in (select id from demo);

with demo as (
  select n.id from public.nests n join public.statements s on s.id = n.statement_id
   where s.source = 'x' and s.source_ref = 'demo-001'
)
delete from public.penalties    where nest_id in (select id from demo);

with demo as (
  select n.id from public.nests n join public.statements s on s.id = n.statement_id
   where s.source = 'x' and s.source_ref = 'demo-001'
)
delete from public.nest_freezes where nest_id in (select id from demo);

with demo as (
  select n.id from public.nests n join public.statements s on s.id = n.statement_id
   where s.source = 'x' and s.source_ref = 'demo-001'
)
delete from public.chat_messages where nest_id in (select id from demo);

commit;

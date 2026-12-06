-- 둥지 리포트(12/6 석이가 Claude에게 맡김, 팀원2 확인):
-- 1) 비슷한 과거 발언 찾기에 3번째 단계 '섹터·방향만 같은 발언'을 더해요. match_level에 3을 받게 해요.
--    분류 1,296건으로 세어 보니 지금 규칙(섹터·주제·방향)으로는 백테스트 발언·섹터 짝 137개 중 24개(18%)만
--    5건을 찾았고, 섹터·방향만 보면 63개(46%)가 찾았어요. 5건 기준은 그대로 두고 단계만 넓혀요.
-- 2) 리포트(비밀 키, service_role)가 다시 계산할 때 지난 줄을 지울 수 있게 두 테이블에만 delete 권한을 줘요.
--    statement_sectors: 다시 분류해서 빠진 섹터 줄 / nest_similar: 다시 계산해서 빠진 비슷한 발언 줄.
--    코드는 항상 발언 id·둥지 id 조건을 붙여 지워요(조건 없는 delete는 코드가 막아요).
--
-- 이 파일의 SQL: 제약 조건 하나를 바꿔 끼우려고 'drop constraint'가 있어요. 데이터는 지우지 않아요.

alter table public.nest_sectors drop constraint nest_sectors_match_level_check;
alter table public.nest_sectors add constraint nest_sectors_match_level_check check (match_level in (0, 1, 2, 3));
comment on column public.nest_sectors.match_level is
  '몇 번째에서 찾았나: 0 섹터·주제·방향·단계·인물 / 1 단계 넓힘 / 2 인물 넓힘 / 3 주제 넓힘(섹터·방향만). 비어 있으면 근거 부족';

grant delete on public.statement_sectors, public.nest_similar to service_role;

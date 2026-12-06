-- 04 스토리 원 안 그림(12/6 석이): 둥지의 섹터 이름으로 Claude API가 만든 SVG 그림을 둥지에 붙여요.
-- 만드는 곳은 report/thumbnail.py(비밀 키 service_role, 석이 컴퓨터). 화면은 <img>로만 그려요(그림 안 스크립트가 돌지 않게).
-- 글자·로고·얼굴·사람 없는 추상 그림만 받고, 코드가 허용 목록으로 한 번 더 걸러요.
-- 비어 있으면 화면은 회색 원이에요.
--
-- 이 파일에는 지우는 SQL이 없어요.

alter table public.nests
  add column thumbnail_svg text
  check (thumbnail_svg is null or (length(thumbnail_svg) <= 20000 and thumbnail_svg like '<svg%'));

comment on column public.nests.thumbnail_svg is
  '스토리 원 안 그림(SVG 글). 섹터 이름으로 Claude API가 만든 생성 그림이고 글자·로고·얼굴이 없어요. report/thumbnail.py가 채워요';

-- 읽기: nests 테이블 전체 select 권한(20261206110000)에 이 칸도 들어가요.
-- 쓰기: service_role의 nests update 권한(20261206200000)으로 채워요.

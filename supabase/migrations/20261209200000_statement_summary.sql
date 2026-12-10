-- 35. 발언의 긴 AI 요약 칸(12/9 도연 요청, 가안)
-- 둥지 게시물의 '원문 보기' 화면 맨 위 'AI 요약' 칸에 쓸 서너 문장 요약이에요.
-- report/classify.py의 --summarize가 Claude API로 받아 채워요(원문에 없는 내용 · 숫자는 코드가 걸러요).
-- 화면은 statements를 읽는 기존 권한(누구나 읽기)으로 읽고, 리포트(service_role)는 기존 고치기 권한으로 써요.
-- 권한을 새로 주지 않아요. 지우는 SQL 없음(drop · truncate · delete 없음).

alter table public.statements
  add column if not exists summary text
    check (summary is null or char_length(summary) between 1 and 600);

comment on column public.statements.summary is
  '원문 보기 화면의 AI 요약(서너 문장, report.classify --summarize). 원문에 없는 내용을 더하지 않아요. 비어 있으면 화면은 한 줄 요약을 보여요.';

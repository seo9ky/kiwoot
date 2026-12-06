-- X 실시간 수집(12/6 석이가 정함): 발언을 가져온 시각을 남겨 '게시 → 수집' 지연을 재요.
-- report/collect/x_live.py가 넣어요(비밀 키). 과거 파일로 넣은 발언은 비어 있어요.
-- 지우는 SQL 없어요.

alter table public.statements add column collected_at timestamptz;
comment on column public.statements.collected_at is '수집기가 가져온 시각(실시간 수집만). published_at과의 차이가 수집 지연';

-- 계정마다 가장 새 게시물을 빨리 찾게(수집기가 바퀴마다 물어요)
create index statements_source_speaker_published_idx on public.statements (source, speaker, published_at desc);

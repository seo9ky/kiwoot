-- 48. 둥지 섹터의 '비슷한 과거 정책' 요약 문장 칸(12/10 밤 한별, 석이 지시 · 노션 기획서 05절 ⑥ 신호 정리, 가안)
-- report/CLAUDE.md '둥지 리포트 글'(12/8 석이): 틀(건수 · 방향 · 근거 부족 문장)은 코드가 쓰고,
-- Claude API는 섹터마다 '비슷한 과거 발언이 어떤 정책이었는지' 한두 문장만 써요.
-- report/sector_note.py가 과거 발언의 제목 · 요지만 보내 받고, 숫자 · 방향 · 쓰지 않는 말이 든 문장은 버려요(버리면 비어 있음).
-- 화면은 nest_sectors를 읽는 기존 권한(누구나 읽기)으로 읽고, 리포트(service_role)는 기존 고치기 권한으로 써요.
-- 권한을 새로 주지 않아요. 지우는 SQL 없음(drop · truncate · delete 없음).

alter table public.nest_sectors
  add column if not exists policy_note text
    check (policy_note is null or char_length(policy_note) between 1 and 300),
  add column if not exists policy_note_at timestamptz;

comment on column public.nest_sectors.policy_note is
  '비슷한 과거 발언이 어떤 정책이었는지 한두 문장(AI 요약, report.sector_note). 숫자 · 방향 말 없음. 비어 있으면 화면은 아무것도 그리지 않아요.';
comment on column public.nest_sectors.policy_note_at is
  'policy_note를 만든 시각';

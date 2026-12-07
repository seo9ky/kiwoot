-- 27. 시연 채팅의 닉네임을 커뮤니티에서 흔히 쓰는 모양으로 바꿔요(12/7 석이 요청, 시연용).
-- 12/7까지 채팅을 쓴 10명의 '둥지새0000' 닉네임만 바꿔요. 짝은 무작위로 정했어요.
-- 새 닉네임은 모두 둥지 지킴이 닉네임 규칙(lib/keeper/rules.ts checkNickname)을 통과해요.
-- 채팅·투표·모이는 user_id로 이어져 있어 그대로 새 닉네임으로 보여요. 닉네임은 profiles에만 있어요.
-- 지우는 SQL 없음(drop · truncate · delete 없음). 옛 닉네임이 없으면 그 줄은 아무것도 안 바뀌어요.

update public.profiles as p
set nickname = m.new_name
from (values
  ('둥지새1050', '느긋한거북이'),
  ('둥지새1338', '장기투자곰'),
  ('둥지새1888', '소심한개미'),
  ('둥지새5695', '배당좋아'),
  ('둥지새6272', '공부하는개미'),
  ('둥지새6591', '커피한잔개미'),
  ('둥지새7967', '퇴근후차트'),
  ('둥지새8141', '출근길시황'),
  ('둥지새8277', '새내기주주'),
  ('둥지새8983', '아침시황러')
) as m(old_name, new_name)
where p.nickname = m.old_name
  and not exists (select 1 from public.profiles q where q.nickname = m.new_name);

-- 46 · 레드라인 규칙 넓히기(12/10 밤 한별, 노션 '둥지지킴이 (관리감독) 기획 및 기술'의 관리 감독 표)
-- 표: 투자 권유 · 리딩 · 외부 유도 · 개인정보 · 사칭은 출시부터 차단(레드라인).
-- 42번이 만든 설정값 keeper.redline_rules에 규칙 이름을 더해요. post_chat → 벌점 함수가 채팅의 rule_hits와 이 목록을
-- 견줘 겹치면 위반 횟수와 상관없이 바로 임시 이용 정지(운영자 검토)예요. 규칙 코드는 nest/lib/keeper/rules.ts.
-- - 투자 권유: guaranteed_profit(fraud_guarantee는 이미 있음)
-- - 리딩 · 외부 유도: outside_room · messenger_link
-- - 개인정보: phone_number · phone_number_spelled · email · card_number · account_number(personal_id_number는 이미 있음)
-- - 사칭: impersonation(이미 있음)
-- 있던 이름은 그대로 두고 더하기만 해요. 다른 설정값(election 등)은 건드리지 않아요.
-- 지우는 SQL 없음(drop · truncate · delete 없음).

update public.app_settings
   set value = jsonb_set(
     value,
     '{redline_rules}',
     (select jsonb_agg(r order by r)
        from (select jsonb_array_elements_text(coalesce(value -> 'redline_rules', '[]'::jsonb)) as r
              union
              select unnest(array[
                'guaranteed_profit',
                'outside_room',
                'messenger_link',
                'phone_number',
                'phone_number_spelled',
                'email',
                'card_number',
                'account_number'
              ])) as names)
   )
 where key = 'keeper';

-- 채팅창 자동 얼리기 (노션 8절·17절, 가안)
-- 10초마다 열린 둥지마다 최근 1분을 보고, 조건 4개 가운데 2개 이상이면 얼려요.
--   1 글 속도: 최근 1분 글 수가 직전 10분의 1분 평균의 3배 이상
--   2 가린 채팅: 최근 1분 글 가운데 가린 채팅·전송 차단이 15% 이상
--   3 같은 문장: 최근 1분 글 가운데 가장 많이 나온 같은 문장이 20% 이상
--   4 신고 5건: 신고 기능(chat_reports)이 아직 없어서 지금은 늘 0이에요
-- 글이 너무 적을 때 걸리지 않게, 최근 1분 글이 5건 이상일 때만 봐요(가안).
-- 얼리는 시간(1·2·3분)은 freeze_nest()가 정하고, 모두에게 채널 'nest:<id>'로 알려요.
-- Supabase Cron(pg_cron)을 켜요. 지우는 SQL 없어요.

create extension if not exists pg_cron;

create function public.check_auto_freeze()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nest     record;
  v_recent   integer;
  v_before   integer;
  v_hidden   integer;
  v_same     integer;
  v_reasons  text[];
  v_freeze   jsonb;
  v_count    integer := 0;
begin
  for v_nest in
    select n.id from public.nests n
     where n.closed_at is null and n.closes_at > now()
       and not exists (select 1 from public.nest_freezes f where f.nest_id = n.id and f.ends_at > now())
  loop
    select count(*),
           count(*) filter (where state in ('hidden', 'blocked'))
      into v_recent, v_hidden
      from public.chat_messages
     where nest_id = v_nest.id and created_at > now() - interval '1 minute';

    continue when v_recent < 5;

    select count(*) into v_before from public.chat_messages
     where nest_id = v_nest.id
       and created_at > now() - interval '11 minutes'
       and created_at <= now() - interval '1 minute';

    select coalesce(max(c), 0) into v_same from (
      select count(*) as c from public.chat_messages
       where nest_id = v_nest.id and created_at > now() - interval '1 minute'
       group by lower(regexp_replace(body, '\s+', '', 'g'))
    ) t;

    v_reasons := '{}';
    if v_recent >= 3 * (v_before / 10.0) then
      v_reasons := array_append(v_reasons, 'speed_3x');
    end if;
    if v_hidden::numeric / v_recent >= 0.15 then
      v_reasons := array_append(v_reasons, 'hidden_15pct');
    end if;
    if v_same::numeric / v_recent >= 0.20 then
      v_reasons := array_append(v_reasons, 'same_text_20pct');
    end if;

    if coalesce(array_length(v_reasons, 1), 0) >= 2 then
      v_freeze := public.freeze_nest(v_nest.id, v_reasons);
      perform realtime.send(jsonb_build_object('endsAt', v_freeze->>'ends_at', 'auto', true),
                            'freeze', 'nest:' || v_nest.id, true);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.check_auto_freeze() from public, anon, authenticated;
grant execute on function public.check_auto_freeze() to service_role;

-- 10초마다(같은 이름이면 바꿔 써요)
select cron.schedule('kiwoot-auto-freeze', '10 seconds', 'select public.check_auto_freeze()');

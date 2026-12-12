# supabase/ — DB 구조 (관리자, 12/9부터 셋 · 12/10부터 다섯)

## 지금 상태 (12/6 확인)

- 프로젝트 이름 `kiwoot`, 서울 리전(ap-northeast-2), Postgres 17, 켜져 있음
- 아래 1~49번 적용함(1~19번은 12/6 23:21 함수·테이블로 확인. 일부는 SQL Editor로 넣어 마이그레이션 기록에는 없어요. 20번은 12/7 10:20, 21번은 12/7 15:35, 22번은 12/7 15:47, 23번은 12/7 16:17, 24번은 12/7 16:35 Claude가 MCP로 적용, 25번은 12/7 16:49 전에 석이가 SQL Editor로 적용, 26 · 27번은 12/7 17:45, 28번은 12/7 17:57, 29번은 12/7 18:11, 30번은 12/8 15:08, 31번은 12/8 20:52, 32번은 12/8 21:30 Claude가 MCP로 적용, 33 · 34번은 MCP로 적용(마이그레이션 기록 12/9 10:59 · 12:42), 35 · 36번은 12/9 21:21 · 21:24 Claude가 MCP로 적용, 37번은 12/10 02:27, 38번은 12/10 03:46, 39 · 40번은 12/10 11:35 · 11:36, 41번은 12/10 12:05, 42번은 12/10 12:55, 43번은 12/10 13:06, 44번은 12/10 14:22, 45번은 12/10 16:52, 47번은 12/10 17:30, 49번은 12/10 18:20 Claude가 MCP로 적용, 46번은 12/10 17:10쯤, 48번은 12/10 18:14 한별이 SQL Editor로 적용해 마이그레이션 기록에는 없어요). 기준 데이터가 들어 있어요(화면 확인용 가짜 1번 둥지는 12/9 석이가 지웠어요)
- 무료 요금제: DB 0.5GB, 7일 동안 활동이 적으면 멈춤, 실시간 동시 접속 200·초당 100건

## 적용하는 법 (관리자, 또는 관리자가 시키면 Claude)

Supabase 대시보드 → SQL Editor에서 아래 순서로 파일 내용을 붙여 넣고 Run해요. 이미 적용한 파일은 다시 돌리지 않아요. Claude가 할 때는 Supabase MCP의 `list_migrations`로 이미 적용됐는지 본 뒤 `apply_migration`으로 돌려요(이름은 파일 이름에서 시각을 뺀 것, 예: `past_nests`). 관리자가 여럿이라 적용하기 전과 뒤에 팀 메신저에 번호를 알려요.

1. `migrations/20261206090000_reference_tables.sql` — 기준 데이터 테이블 5개
2. `migrations/20261206090100_statements_nests_votes.sql` — 발언·둥지·참여 테이블 10개
3. `seed/reference_data.sql` — 섹터 62 · 시장 9 · 종목 1,505 (다시 돌려도 돼요)
4. `migrations/20261206100000_fk_indexes_and_revoke.sql` — 연결 칸 색인 8개, `rls_auto_enable()` 실행 권한 거두기(Supabase 점검 경고 정리)
5. `migrations/20261206110000_table_grants.sql` — 화면이 테이블을 읽을 수 있게 역할별 권한(GRANT). 이게 없으면 RLS 정책이 있어도 읽기가 막혀요
6. (지움) `seed/demo_nest.sql` — 화면 확인용 가짜 둥지 1개를 넣던 파일이에요. 12/9 석이가 그 둥지(1번)를 지우면서 파일도 지웠어요. 가짜 건수가 실제 값처럼 보이니 다시 만들지 않아요. 다른 글이 7번부터의 번호를 가리켜서 6번 자리는 비워 둬요
7. `migrations/20261206120000_chat.sql` — 실시간 채팅과 관리·감독: `chat_messages`·`penalties`·`sanctions`·`nest_freezes`, 보내기 함수 `post_chat()`, 지난 글 읽기 `recent_chat()`, 채널 `nest:<id>` 받기 정책
8. `migrations/20261206130000_votes.sql` — 종목 시트 투표: `cast_vote()`(종목마다 1표), `vote_tally()`(열린 둥지는 내가 투표한 종목만, 닫힌 둥지는 모두)
9. `migrations/20261206140000_operator.sql` — 운영자 화면: 둥지 열기·닫기·다시 열기, 검토 목록과 검토하기(되돌리면 그 글의 벌점 한 줄을 지움)
10. `migrations/20261206150000_auto_freeze.sql` — 채팅창 자동 얼리기: Supabase Cron(pg_cron)을 켜고 10초마다 `check_auto_freeze()`. 조건 4개 중 2개 이상이면 얼리고 채널로 알림
11. `migrations/20261206160000_vote_checks.sql` — 투표 조작 탐지: 조건 3개(몰림·동시·새 계정) 중 2개 이상이면 그 표를 '확인 중'으로 두고 결과에 세지 않아요. 운영자가 정상으로 넣거나 빼요. **`vote_tally()`를 지웠다가 다시 만들고(drop function), `votes` 직접 넣기 권한을 거둬요(revoke)**
12. `migrations/20261206170000_chat_reports.sql` — 채팅 신고: `chat_reports` 테이블, 신고하기 `report_chat()`(한 글에 1번, 10분에 10번), 운영자 '신고된 채팅' 목록과 가리기·문제없음, 자동 얼리기 조건 4(최근 1분 신고 5건)를 `check_auto_freeze()`에 더함. 지우는 SQL 없어요
13. `migrations/20261206180000_sanction_appeals.sql` — 이의제기: 채팅 금지·정지를 받은 본인이 `appeal_sanction()`으로 한 번 보내고, 운영자가 `review_appeal()`로 조치 풀기·그대로 두기. **조치 풀기는 그 사람·그 둥지의 벌점 줄을 지워요(조건 있는 delete)**
14. `migrations/20261206190000_statements_collected_at.sql` — X 실시간 수집: `statements.collected_at`(가져온 시각) 칸과 계정별 최신 글 찾기 색인. 지우는 SQL 없어요
15. `migrations/20261206200000_report_service_grants.sql` — 둥지 리포트 적재 권한: 비밀 키(`service_role`)에 기준 데이터 읽기, 발언·주가·반응·둥지 신호 테이블 읽기·넣기·고치기. 지우기 권한은 주지 않아요. 지우는 SQL 없어요
16. `migrations/20261206210000_report_level3_and_deletes.sql` — 비슷한 발언 찾기 3단계(`match_level` 3 = 섹터·방향만 같음)와, 리포트가 다시 계산할 때 `statement_sectors`·`nest_similar`의 지난 줄을 지울 권한(service_role). **제약 조건을 바꿔 끼우려고 `drop constraint`가 있어요(데이터는 안 지움)**
17. `migrations/20261206220000_stocks_market_cap_grant.sql` — 키움 시가총액 받기(service_role)가 `stocks`의 `market_cap`·`market_cap_date` 두 칸만 고칠 수 있게 해요. 지우는 SQL 없음
18. `migrations/20261206230000_nest_thumbnails.sql` — 04 스토리 원 안 그림: `nests.thumbnail_svg`(SVG 글, 2만 자 이하, `<svg`로 시작). `report/thumbnail.py`가 채워요. 지우는 SQL 없음
19. `migrations/20261206235000_chat_feeds.sql` — 모이 주기(가안): `chat_feeds` 테이블, 모이 주기 `give_feed()`(한 글에 한 사람 1번, 내 채팅·가린 채팅·닫힌 둥지 안 됨, 1분에 30번), 둥지마다 모이·채팅 수 `nest_activity()`. 지우는 SQL 없음
20. `migrations/20261207000000_review_fixes.sql` — 12/6 전체 검토에서 찾은 DB 문제 고치기. 지우는 SQL 없음(drop·truncate·조건 없는 delete 없음). **권한을 거두는 revoke와 닉네임 길이 제약(1~20자)이 있어요**
    - 서버(service_role)가 채팅의 판정 칸(원문 빼고)을 읽게: '이유 보기'·운영자 '판정 현황'
    - 채팅창 자동 얼리기 기준 고침(분당 10건 · 같은 문장 3번 · 가린 채팅 2건 · 신고한 사람 5명, 가안), 알림에 얼린 시간·조건
    - 벌점·조치를 `add_penalty()` 하나로: 12점을 넘긴 뒤 다른 둥지, 늦은 판정(`hide_chat_late()`)도 조치를 따져요. 같은 사람의 보내기를 한 줄로 세워요
    - 닉네임: 서버가 본 뒤에만 프로필(`prepare_profile()`), 투표가 브라우저 닉네임으로 프로필을 만들지 않게, 화면의 닉네임 직접 고치기 권한 거두기
    - 운영자: 다시 열면 연 시각도 지금, 닫으면 그 둥지의 얼림·채팅 정지 끝, 분류 전 발언은 열지 않기, 발언 목록 새 모양(`operator_statement_list()`), 이의제기 사유(`send_appeal()`·`operator_appeal_list()`), 둥지 단위 확인 중 표 정하기(`review_held_votes_nest()`)
    - 피그마 06: 채팅 줄마다 모이 수·모이 배지·내 글(`chat_line_info()`), 모이를 주면 채널로 알림, 둥지 참여 인원(`nest_people()`)
    - 쓰지 않는 기본 권한(TRUNCATE·TRIGGER·REFERENCES)을 채팅·투표·프로필 테이블에서 거둬요
    - 웹은 20번 전후 어느 쪽에서도 돌아가요(새 함수가 없으면 옛 함수로 읽어요)
21. `migrations/20261207150000_chat_presence.sql` — 채팅방에 지금 있는 사람 수(Realtime Presence). `nest:<id>:people` 채널의 presence 받기 · 알리기 정책 두 개. 지우는 SQL 없음. 적용 전에는 채팅 시트 머리의 인원 수가 빠질 뿐 채팅은 그대로 돼요
22. `migrations/20261207160000_nest_likes.sql` — 키무새 게시물 하트: `nest_likes` 테이블(둥지마다 한 사람 1번), 누르기 · 취소 `set_nest_like()`(열린 둥지만, 1분에 30번), 수 · 내가 눌렀는지 `nest_like_info()`. 지우는 SQL 없음(취소는 본인 하트 한 줄만 지움). 적용 전에는 게시물의 하트 수가 빠지고 누르면 '누르지 못했어요'가 떠요
23. `migrations/20261207170000_chat_edit_delete.sql` — 내 채팅 고치기 · 지우기(가안): `chat_messages`에 `edited_at` · `deleted_at` 칸, 고치기 전 글 `chat_message_edits`(운영자용, 정책 없음), 지난 채팅 새 읽기 `chat_page()`(고친 시각 · 지웠는지), 고치기 `edit_chat()`(서버만, 판정을 다시 받음, 새 글과 같은 문 앞 확인), 지우기 `delete_chat()`(본인, 원문은 남기고 화면에는 '삭제된 채팅입니다'). 옛 `recent_chat()`은 모양 그대로 두고 지운 글의 글만 감춰요. 지우는 SQL 없음. 적용 전에는 메뉴의 고치기 · 지우기가 '하지 못했어요'로 끝나고 채팅은 그대로 돼요
24. `migrations/20261207180000_stock_room_brief.sql` — 종목 시트의 종목방 칸: `stock_room_brief()` 한 함수가 마지막 거래일 종가와 전 거래일 대비 %(키움 일봉, SQL이 계산), 이 둥지 채팅에서 종목 이름을 말한 사람 수, 그 가운데 최근 채팅 한 줄(가린 뒤 글)을 돌려줘요. 투표 수는 쓰지 않아요. 지우는 SQL 없음. 적용 전에는 종목방 칸에 이름만 나와요
25. `migrations/20261207190000_feed_cancel.sql` — 모이 취소(가안): 취소하기 `take_back_feed()`(열린 둥지만, 본인이 준 모이 한 줄만 지움 · 1분에 10번), 취소 기록 `chat_feed_cancels`(정책 없음), 내가 모이를 준 글 `chat_my_feeds()`. **조건 있는 delete가 있어요(본인 모이 한 줄)**. drop · truncate · 조건 없는 delete 없음. 적용 전에는 메뉴가 늘 '모이 주기'이고 채팅은 그대로 돼요
26. `migrations/20261207200000_community_join.sql` — 커뮤니티 가입(가안): `profiles`에 고른 그림 `avatar`(face-01~21만) · 가입 시각 `joined_at` 칸, 가입하기 `join_community()`(서버만, 닉네임은 바꾸지 않음), 내 가입 상태 `my_join()`(로그인한 본인), 채팅 줄 얼굴 `profile_avatars()`(닉네임 200개까지, 그림을 고른 사람만). 지우는 SQL 없음. 적용 전에는 04에서 가입 화면을 거치지 않고 전처럼 둥지로 가요
27. `migrations/20261207210000_community_nicknames.sql` — 시연 채팅 닉네임 바꾸기(시연용, 12/7 석이 요청): 채팅을 쓴 10명의 '둥지새0000'을 커뮤니티에서 흔히 쓰는 닉네임(예: 소심한개미, 퇴근후차트)으로 바꿔요. `profiles.nickname`만 고치는 update예요(옛 이름인 줄만, 새 이름이 이미 있으면 건너뜀). 지우는 SQL 없음. 채팅 · 투표 · 모이는 이용자 번호로 이어져 새 이름으로 보여요
28. `migrations/20261207220000_profile_home.sql` — 가입 7 프로필 홈: `my_profile_home()`(로그인한 본인만) 한 함수가 가입 상태 · 닉네임 · 그림, 내 채팅 수(전송 차단 · 지운 글 빼고), 내 채팅이 받은 모이 수와 모이 배지(30일 10개, 가안), 최근 채팅 30줄(가린 뒤 글, 가린 · 지운 글은 글 없이)과 최근 투표 30줄(내 표만)을 돌려줘요. 지우는 SQL 없음. 적용 전에는 프로필 홈에 숫자와 활동이 빠져요
29. `migrations/20261207230000_report_mute.sql` — 신고 누적 채팅 금지(가안, 12/7 석이 요청): 한 채팅에 다른 이용자 3명이 신고하면(운영자가 '문제없음'으로 정한 신고는 빼고) 글쓴이를 그 둥지에서 5분 채팅 금지, 채널로 'sanction' 알림. 한 채팅에 한 번(`sanctions.report_message_id`), 이미 금지 · 정지 중이면 겹쳐 걸지 않음, 벌점은 없음. `report_chat()`을 고쳐 신고마다 `mute_by_reports()`를 불러요. **적용할 때 열린 둥지에서 이미 신고 3명이 넘은 채팅에도 한 번 걸어요.** 지우는 SQL 없음
30. `migrations/20261208140000_gov_sources_disclosures.sql` — 발언 · 공시 수집 넓히기(12/8 석이 요청): `statements.source`에 트루스소셜 `truth`를 더하고, 공시 `disclosures` 테이블(DART · SEC 8-K, 우리 종목에 이어진 것만, 제목 · 접수일 · 원문 주소)을 만들어요. AI 요약 칸(`headline` · `summary`, `report/disclosure_summary.py`가 채움)도 있어요. RLS 켜고 정책 없음, 수집기(service_role)는 읽기 · 넣기 · 고치기. 종목 시트 '관련 공시'는 `stock_disclosures(둥지, 종목)`으로만 읽어요(둥지가 닫힌 때까지 60일, 새것 3개). **source 제약을 바꿔 끼우려고 `drop constraint`가 있어요(데이터는 안 지움)**
31. `migrations/20261208210000_closed_nest_chat_private.sql` — 닫힌 둥지의 채팅 비공개(12/8 석이가 정함): `chat_page()` · `recent_chat()` · `chat_line_info()`는 닫힌 둥지에 빈 목록, `stock_room_brief()`는 종가 · %만 주고 말한 사람 0 · 최근 채팅 없음, `my_profile_home()`은 닫힌 둥지의 내 채팅 글을 비우고 `closed: true`(수는 그대로). 닫힘은 `post_chat()`과 같은 기준(`closed_at` 있음 또는 `closes_at` 지남). 채팅 줄은 지우지 않아요(운영자 화면 · 회사 안 보관은 그대로). 모두 `create or replace`라 돌려주는 모양은 같아요. 지우는 SQL 없음
32. `migrations/20261208230000_closed_nest_likes.sql` — 닫힌 둥지에도 게시물 하트(12/8 석이 요청): `set_nest_like()`에서 닫힌 둥지 확인만 빼요(로그인 · 1분에 30번 · 한 사람 1번은 그대로). `create or replace`, 지우는 SQL 없음(취소는 본인 하트 한 줄만 지움, 22번과 같음). 적용 전에는 닫힌 둥지에서 하트를 누르면 '닫힌 둥지에는 하트를 누를 수 없어요'가 떠요
33. `migrations/20261209100000_past_nests.sql` — 지난 발언의 닫힌 둥지 · 08 묶어 읽기(12/9 석이 요청): `open_past_nest()`(service_role만)는 이미 지난 발언으로 '그때 열렸다 닫힌' 둥지를 만들어요(연 시각 = 게시 시각, 닫힌 시각 = 게시 + 24시간, 게시한 지 24시간이 안 지났거나 섹터 없거나 둥지가 있으면 막음). `report/past_nests.py`가 불러요. `vote_tally_many()` · `nest_like_many()`는 08 둥지 보관함이 둥지마다 따로 부르던 `vote_tally()` · `nest_like_info()`를 한 번에 읽어요(표 · 하트가 있는 줄만, 줄 한도 1,000에 안 잘리게). 지우는 SQL 없음. 적용 전에는 웹이 예전처럼 둥지마다 읽어요
34. `migrations/20261209120000_stock_disclosures_all.sql` — 종목 시트 '관련 공시'를 최근 30일 안 공시 모두로(12/9 석이 요청): `stock_disclosures()`의 기간을 60일에서 30일로 줄이고, 한도를 10에서 1,000(PostgREST 한 번 응답 한도)으로 올려요. 모양 · 권한 · 기본값은 그대로, `create or replace`, 지우는 SQL 없음. 적용 전에는 화면이 60일 안 10개까지 보여요
35. `migrations/20261209200000_statement_summary.sql` — 발언의 긴 AI 요약 칸(12/9 도연 요청, 가안): `statements.summary`(글, 600자 이하). 둥지 게시물 '원문 보기' 화면의 'AI 요약' 칸에 써요. `report.classify --summarize`가 채우고, 화면은 기존 읽기 권한으로 읽어요. 권한을 새로 주지 않아요. 지우는 SQL 없음. 12/9 21:21 적용(적용할 때 요약이 있는 발언은 0건). 칸이 비어 있으면 화면은 한 줄 요약을 보여요
36. `migrations/20261209230000_crowd_activity.sql` — 시연 커뮤니티 채우기(12/9 석이가 정함, '시연 커뮤니티 채우기 기획서' 3 · 4 · 5 · 7 · 10절). 가상 이용자의 활동을 DB에 실제 줄로 넣고 화면은 지금처럼 DB가 센 값을 읽어요. **조건 있는 delete가 있어요(`set_nest_scrap()`이 본인 스크랩 한 줄만 지움, 하트 취소와 같음)**. drop · truncate · 조건 없는 delete 없음. 임시 Postgres에 1~36번을 차례로 적용하고 시험 107개로 확인했어요(12/9). 12/9 21:24 적용: 실제 DB의 함수 17 · 칸 13 · 색인 8이 시험한 것과 같고, 역할별 권한도 뜻한 대로예요
37. `migrations/20261210030000_crowd_live.sql` — 열린 둥지의 가상 이용자 활동을 실시간 커뮤니티처럼(12/10 석이 요청). `crowd_presence` 표와 `crowd_seen()`(가상 이용자가 채팅방에 들어와 있음), `crowd_delete_chat()`(가상 이용자가 자기 글 지우기, `delete_chat()`과 같은 규칙), `crowd_unlike()`(가상 이용자의 하트 거두기), `nest_live_stats()`의 'crowd_recent'에 최근 2분 안에 들어와 있던 가상 이용자를 더함(create or replace, 모양 같음). **조건 있는 delete가 있어요(`crowd_unlike()`가 가상 이용자의 하트 줄만 n개까지, `crowd_seen()`이 그 둥지의 10분 넘은 `crowd_presence` 줄만)**. drop · truncate · 조건 없는 delete 없음. 12/10 02:27 적용: 함수 3개 생김, 다음 바퀴부터 열린 둥지 17개에 들어와 있는 가상 이용자 줄 945개(둥지마다 15~88명, 새벽이라 0.6배), 한 바퀴에 고치기 3 · 지우기 1 · 하트 거두기 6, 오류 0
    - 가상 이용자 표 `crowd_users`(통계 · 둥지 지킴이 데이터에서 뺄 때 이 표만 봐요, 화면은 못 읽음)와 등록 `crowd_join()`(만들 때 app_metadata에 `crowd: true`를 단 계정만 받아요. 실제 이용자를 가상으로 잘못 넣지 않게)
    - 게시물 스크랩 `nest_scraps` · `set_nest_scrap()` · `nest_scrap_many()`(하트와 같은 규칙: 한 사람 1번, 닫힌 둥지도 됨, 1분에 30번)
    - 가상 영웅문S# 종목방 `stock_room_lines` · `stock_room_page()` · `stock_room_info()`. 종목 시트 종목방 칸의 `stock_room_brief()`는 참여 인원 · 최근 채팅을 이 종목방에서 읽어요(둥지 채팅이 아니라 닫힌 둥지에도 같게, `create or replace`라 모양은 그대로)
    - 서버만 읽고 쓰는 설정 `app_settings`('crowd' 한 줄, 꺼짐으로 시작)
    - 가상 활동 넣기(service_role만): `crowd_vote` · `crowd_feed` · `crowd_like` · `crowd_scrap` · `crowd_past_chat`(이미 닫힌 둥지에 열려 있던 시각으로) · `crowd_room_chat` · `crowd_report`, 채운 양 `crowd_nest_counts()`. 가상 이용자의 줄만 만들고 기존 함수와 같은 검사를 해요. 모이 · 신고는 가상 이용자의 글에만 해요. 가상 투표는 이상 투표 확인을 거치지 않아요(운영자 이상 투표에 섞이지 않게). 한 번에 1,000줄까지
    - 다시 읽기 `nest_live_stats()`(하트 · 스크랩 · 채팅 · 모이 · 투표 결과 · 최근 5분 안에 활동한 가상 이용자 수), 남이 받은 조치 안내 줄 `nest_sanction_notes()`(누구인지 없이 걸린 규칙 이름만, 닫힌 둥지는 빈 목록), 운영자 판정 현황 `operator_judged_chats()`(가상 채팅 뺌), 채팅 색인(둥지 · 시각)
    - 적용한 뒤로 종목 시트 종목방 칸의 참여 인원 · 최근 채팅은 가상 종목방에서 와요(채우기 전에는 0명 · 빈 칸). 그 밖의 화면은 그대로예요(새 함수를 아직 부르지 않아요)
38. `migrations/20261210120000_nest_views.sql` — 둥지 게시물 조회수(12/10 석이 요청, 영웅문S# 알리미 게시물의 '조회수 N' 모양). `nest_views` 표(둥지 · 이용자마다 한 줄, 한 사람이 한 둥지에 1만 올림), 보기 남기기 `record_nest_view()`(로그인한 본인, 조회수를 돌려줌), 읽기 `nest_view_count()`, 활동한 사람(투표 · 채팅 · 모이 · 하트 · 스크랩 · 들어와 있던 가상 이용자)을 본 사람으로 남기는 `nest_views_from_activity()`(service_role만, 적용할 때 모든 둥지에 한 번 부르고 `crowd:backfill`이 채운 뒤 불러요), `crowd_seen()`이 들어와 있는 가상 이용자를 본 사람으로도 남기게(create or replace, 모양 같음). **조건 있는 delete가 있어요(`crowd_seen()`의 10분 넘은 `crowd_presence` 줄, 37번과 같음)**. drop · truncate · 조건 없는 delete 없음. 적용 전에는 게시물에 조회수가 빠져요. 12/10 03:46 적용: 함수 3개 생김, 둥지 332개 모두에 본 사람 42,395줄(둥지마다 42~272명, 실제 이용자 줄 22개), 점검 경고는 하트 · 스크랩 함수와 같은 종류(정책 없는 RLS 표 · 로그인 없이 부르는 읽기 함수)뿐
39. `migrations/20261210140000_join_without_avatar.sql` — 그림 없이 가입(12/10 석이 요청): `join_community()`가 그림을 비워 받으면 그림 칸은 그대로 두고 가입 시각만 남겨요. `profile_avatars()`는 가입했는데 그림이 없는 사람에게 `'default'`를 돌려줘 화면이 기본 프로필 그림을 그려요. 둘 다 `create or replace`(모양 · 권한 같음), 지우는 SQL 없음. 적용 전에는 그림을 고르지 않은 가입이 '등록하지 못했어요'로 끝나요
40. `migrations/20261210150000_live_quotes.sql` — 키움 현재가 중계(12/10 석이 요청). `live_quotes` 표(종목마다 한 줄: 현재가 · 등락률 · 받은 시각, RLS 켜고 정책 없음, 넣기 · 고치기는 service_role만)와 화면 읽기 `live_quotes(종목 id 목록)`(200개까지, 로그인 없이 부름). 석이 컴퓨터의 `report/kiwoom/quotes.py`가 넣고, 03 · 04 영웅문S# 영역의 가격 · 등락률이 읽어요. 지우는 SQL 없음. 적용 전이거나 표가 비어 있으면 화면은 시연용 값 그대로예요
41. `migrations/20261210160000_moi_rewards.sql` — 모이 받기(12/10 동동 요청, 기획서 6절, 규칙 · 수는 가안 · 관리자 확인 필요). `moi_rewards` 표(이용자 · 둥지 · 종류마다 한 줄, 종류는 `report` 하나), `moi_tokens` 표(일회용 토큰, 이용자 · 둥지마다 한 줄), 토큰 받기 `moi_report_start()`, 모이 받기 `moi_report_claim()`(토큰은 한 번만, 둥지마다 한 번, 한 번에 1개), 내 모이 `my_moi()`(모이 받기로 받은 수 + 내 채팅이 받은 모이). 두 표는 RLS를 켜고 정책이 없어요(함수로만). 지우는 SQL 없음. 적용 전에는 화면이 '모이 받기' 칸을 그리지 않고 프로필 홈은 전처럼 '받은 모이'예요. 12/10 12:05 적용: 함수 3개 · 표 2개 생김(둘 다 0줄), 점검 경고는 하트 · 스크랩과 같은 종류(정책 없는 RLS 표 · 로그인한 사람이 부르는 함수)뿐
42. `migrations/20261210170000_keeper_steps.sql` — 둥지 지킴이 조치 단계와 과열(12/10 석이, 노션 '둥지지킴이 (관리감독) 기획 및 기술' 4 · 5절). **`drop constraint` 두 개(sanctions의 kind · minutes 검사를 넓혀 다시 끼움, 데이터는 안 지움)와 `review_appeal()`의 조건 있는 delete(받아들인 조치의 벌점 줄 하나)가 있어요.** drop table · truncate · 조건 없는 delete 없음. 임시 Postgres에 1~42번을 차례로 적용하고 시험 33개로 확인했어요(12/10). 12/10 12:55 적용: 함수 9개 생김, 'keeper' 설정 한 줄, `nest_slowmodes` 0줄, 기존 조치 6줄 · 벌점 7줄은 그대로(지금 걸린 조치 0), 새 점검 경고 없음
    - 설정값 `app_settings` 'keeper'(단계 · 시간 · 레드라인 규칙 · 선거 기간 · 과열 기준)와 `keeper_settings()` · `set_keeper_settings()`(서버만)
    - `add_penalty()`가 90일 안 위반 횟수로 조치를 정해요: 1회 경고 · 2회 그 둥지 10분 채팅 금지 · 3회 그 둥지 채팅 정지 · 4회 모든 둥지 7일(`week`) · 5회부터 임시 이용 정지(`suspend`, 운영자 검토). 걸린 규칙이 레드라인이면 바로 `suspend`. 조치에 부른 위반(`penalty_id`)과 검토 상태(`review_state`) 칸
    - 문 앞 확인 `chat_gate()`를 `post_chat()` · `edit_chat()`이 같이 써요: 영구 · 임시 이용 정지 · 7일 금지(모든 둥지) → 그 둥지 채팅 정지 · 채팅 금지(채팅 금지는 이제 그 둥지만) → 얼리기 → 슬로우 모드(새 글만). 새 코드 `banned` · `suspended` · `muted_all` · `slow`
    - 슬로우 모드 표 `nest_slowmodes`(누구나 읽기)와 `slow_nest()`, `check_auto_freeze()`는 셋 중 둘(글 속도 3배 · 가린 채팅 15% · 5분 안 신고 5명)이면 슬로우 모드 → 얼리기 1분 → 2분, 'slow' 알림. `freeze_nest()`는 한 시간 안 1분 → 2분
    - 운영자 `operator_suspensions()` · `review_suspension()`(영구 이용 정지 · 풀어 주기), `review_appeal()`은 그 위반 한 줄만 지워요, `close_nest()`는 슬로우 모드와 그 둥지 채팅 금지도 끝내요, `nest_sanction_notes()`는 풀어 준 임시 정지를 빼요(모양 같음)
    - 적용 전에는 웹이 예전 벌점 규칙대로 돌아요(설정을 못 읽으면 선거 기간은 꺼짐, 슬로우 모드 표가 없으면 그 줄만 빠짐)
43. `migrations/20261210180000_moi_sources.sql` — 모이 모으기 넓히기 · 모이 배지 · 주간 인기 프로필(12/10 석이, 노션 '둥지지킴이 (관리감독) 기획 및 기술' 6절, 숫자는 가안). 지우는 SQL 없음(drop · truncate · delete 없음). 임시 Postgres에 1~43번을 차례로 적용하고 시험 14개(42번 시험 33개도)로 확인했어요(12/10)
    - 설정값 `app_settings` 'moi'(공감 하루 상한 10 · 배지 30일 · 15명 중 1명 · 최소 10 · 인기 프로필 7일)
    - `moi_events` 표(출석 · 투표 모이, RLS 켜고 정책 없음)와 `votes`에 넣을 때 투표 모이를 남기는 트리거(둥지마다 처음 한 표에 1개). 적용할 때 이미 있는 표로 한 번 채워요
    - 출석 `moi_attend()`(로그인한 본인, 하루 한 번), `my_moi()`는 모이 받기 + 출석 + 투표 + 공감(하루 상한)으로 넓힘(earned · received · total 모양은 그대로, report · attend · vote를 더함)
    - `moi_badges` 표와 `refresh_moi_badges()`(Cron `kiwoot-moi-badges` 5분마다, 지우지 않고 덮어씀). `chat_line_info()` · `my_profile_home()`의 배지가 이 표를 읽어요(모양 같음). 배지는 최근 30일 모이 10개 이상이면서 순위가 모이를 모은 사람의 15분의 1 안
    - 주간 인기 프로필 `weekly_popular_profiles()`(로그인 없이 읽음, 닉네임 · 그림 · 모이 수 · 배지만)
    - 적용 전에는 04 주간 인기 프로필이 시연용 값이고 출석은 아무 일도 없어요
    - 12/10 13:06 적용: 투표 모이 34,783줄(이미 있는 표로 채움) · 출석 0줄, 배지 표 309줄(모두 최근 30일 모이 있음) 가운데 배지 21명(15분의 1, 가장 적은 사람이 30일 모이 40), Cron 'kiwoot-moi-badges' 생김, 주간 인기 1~5위 이번 주 모이 35~31. 점검 경고는 하트 · 스크랩과 같은 종류(정책 없는 RLS 표 · 로그인 없이 부르는 읽기 함수)뿐
44. `migrations/20261210190000_moi_report_steps.sql` — 모이 받기: 순서대로 봤는지 서버에서 확인(12/10 도연, 기획서 6절 '일회용 토큰으로 카드를 순서대로 봤는지 확인', 규칙은 가안). 토큰이 두 단계가 돼요: 둥지에 들어옴 `moi_report_start()` → 목록 끝이 화면에 보임 `moi_report_seen()`(새 함수, 토큰을 새것으로 바꿈, 로그인한 본인만) → 모이 받기 `moi_report_claim()`(seen을 거친 토큰만, 안 거쳤으면 `not_seen`). `moi_tokens.seen_at` 칸을 더하고, start · claim은 `create or replace`(모양 · 권한 같음). 서버가 아는 것은 '화면이 단계를 순서대로 알렸다'까지예요. 모이 표 네 개(`moi_rewards` · `moi_tokens` · `moi_events` · `moi_badges`)에서 쓰지 않는 기본 권한(TRUNCATE · TRIGGER · REFERENCES)을 `anon` · `authenticated`에게서 거둬요(20번과 같음). **권한을 거두는 revoke가 있어요.** 지우는 SQL 없음(drop · truncate · delete 없음). 임시 Postgres(PGlite)에 41 · 44번을 넣고 시험 15개로 확인했어요(12/10, 다른 번호는 흉내 낸 표로 대신함). 웹은 44번 전후 어느 쪽에서도 돌아가요(`moi_report_seen`이 없으면 전처럼 start 토큰으로 받아요). 적용할 때 아직 쓰지 않은 토큰은 한 번 막히고, 다시 누르면 새 토큰으로 받아요. 12/10 14:22 적용: `seen_at` 칸 · `moi_report_seen()` 생김(로그인한 본인만), start · claim 권한은 그대로, 모이 표 네 개에 `anon` · `authenticated` 권한 0개. 가상 이용자 한 명으로 둥지 1개에서 불러 봄: 목록 끝을 안 거치면 `not_seen`, 바뀌기 전 토큰은 `bad_token`, 바뀐 토큰으로 `done`, 한 번 더는 `already`. 적용할 때 쓰지 않은 토큰 12줄. 새 점검 경고는 `moi_report_seen`이 '로그인한 사람이 부르는 함수'에 더해진 것 하나(다른 모이 함수와 같은 종류)

45. `migrations/20261210200000_lift_my_sanctions.sql` — 내 제재 풀기(12/10 석이 요청, 시연 · 점검용, 가안): `lift_my_sanctions()`(로그인한 본인만)가 본인에게 지금 걸린 조치(채팅 금지 · 정지 · 7일 · 임시 · 영구 이용 정지)를 모두 끝내요(`ends_at = now()`, 임시 이용 정지는 검토 상태 '풀어 줌'). 01 설정 창의 '둥지 지킴이 제재'가 불러요. 위반 기록(`penalties`)은 그대로라 다음 위반은 횟수를 이어서 세요. 지우는 SQL 없음(drop · truncate · delete 없음). 적용 전에는 설정 창의 '제재 모두 해제'가 '아직 해제할 수 없어요'로 끝나요
46. `migrations/20261210210000_redline_rules_wider.sql` — 레드라인 규칙 넓히기(12/10 밤 한별, 노션 관리 감독 표: 투자 권유 · 리딩 · 외부 유도 · 개인정보 · 사칭은 출시부터 차단). 42번의 설정값 `keeper.redline_rules`에 `guaranteed_profit` · `outside_room` · `messenger_link` · `phone_number` · `phone_number_spelled` · `email` · `card_number` · `account_number`를 더해요(있던 이름 · 다른 설정값은 그대로, `update` 한 줄). 지우는 SQL 없음(drop · truncate · delete 없음). 웹은 적용 전후 모두 돌아가요: 적용 전에는 이 글들이 차단 + 벌점 5만 되고 바로 임시 이용 정지는 걸리지 않아요. 임시 Postgres(PGlite)에서 확인(규칙 5 → 13개, 다른 설정값 그대로, 두 번 돌려도 13개). 12/10 17:10쯤 한별이 SQL Editor로 적용: 'keeper' 설정의 `redline_rules` 13개 확인(SQL Editor로 넣어 마이그레이션 기록에는 없어요)
47. `migrations/20261210220000_vote_moi_per_stock.sql` — 투표 모이를 종목마다(12/10 저녁 석이 요청): 43번 트리거 함수 `moi_on_vote()`를 `create or replace`해서, 한 둥지에서 다른 종목에 투표할 때마다 모이 1개(`moi_events.ref` = '둥지 번호:종목 id'). 그 둥지에서 처음 받는 투표 모이는 43번처럼 둥지 번호로 남겨 첫 종목이 두 번 받지 않아요. 지난 투표는 다시 세지 않아요(적용 뒤 투표부터). 가상 이용자 투표도 같은 트리거를 지나요. 지우는 SQL 없음(drop · truncate · delete 없음). 웹은 적용 전후 모두 돌아가요: 적용 전에는 둥지마다 첫 표에만 '투표 모이' 안내가 떠요. 12/10 17:30 적용: `moi_on_vote()`가 새것으로 바뀜, 적용 뒤 1분 40초의 가상 투표 32건이 모두 모이를 받음(그 둥지 첫 종목 6건은 둥지 번호, 다른 종목 26건은 종목마다), 빠진 투표 0 · 겹친 줄 0
48. `migrations/20261210230000_nest_sector_notes.sql` — 둥지 섹터의 '비슷한 과거 정책' 요약 문장 칸(12/10 밤 한별, 석이 지시 · 노션 기획서 05절 ⑥, 가안). `nest_sectors`에 `policy_note`(300자까지) · `policy_note_at`을 더해요. `report/sector_note.py`가 채우고, 화면은 기존 읽기 권한으로 읽어요(권한 새로 주지 않음). 지우는 SQL 없음(drop · truncate · delete 없음). 웹은 적용 전후 모두 돌아가요: 적용 전에는 문장 읽기만 실패하고 종목 시트에 문장이 안 보여요. 임시 Postgres(PGlite)에서 확인(문장 넣기 됨, 301자 · 빈 글 막힘, 두 번 돌려도 됨). 12/10 18:14 한별이 SQL Editor로 적용: `nest_sectors`에 `policy_note` · `policy_note_at` 두 칸 확인(SQL Editor로 넣어 마이그레이션 기록에는 없어요). 문장은 아직 비어 있어요(키를 받은 뒤 `report.sector_note`로 채워요)
49. `migrations/20261210233000_room_presence.sql` — 종목방 '지금 참여중' 사람 수(12/10 저녁 석이 요청: 실시간 인기 채팅방 · 종목방 참여자 수가 실시간으로 바뀌게). `stock_room_presence` 표(방 · 이용자마다 한 줄, RLS 켜고 정책 없음)와 `crowd_room_seen(종목, 가상 이용자들)`(service_role만, 가상 이용자만 받음, 그 방의 10분 넘은 줄은 지움). 웹 서버(`nest/app/api/rooms/presence`)가 화면이 읽는 방에 대해 1분에 한 번 그 분에 들어와 있는 가상 이용자를 남겨요(활동 엔진이 켜져 있을 때만). `stock_room_info()`(create or replace, 모양 같음)의 people은 최근 2분 안에 들어와 있던 사람 수예요. 들어와 있음 기록이 없는 방은 예전처럼 글을 쓴 사람 수예요. `stock_room_brief()`도 이 값을 읽어요. **조건 있는 delete가 있어요(`crowd_room_seen()`의 그 방 10분 넘은 줄, 37번과 같음)**. drop · truncate · 조건 없는 delete 없음. 웹은 적용 전후 모두 돌아가요(적용 전에는 서버의 남기기만 실패하고 수는 예전 그대로). 12/10 18:20 적용: 04를 연 지 1분 안에 방 13개에 들어와 있음 기록이 생김(방마다 52~162명), 1분 뒤 다시 읽으니 수가 바뀜(예: 브로드컴 162 → 159, 마이크로소프트 152 → 144)
50. `migrations/20261211073000_retime_nest.sql` — 둥지 시각 맞추기(12/11 석이 요청). `retime_nest(둥지, 게시 시각, 미리 보기)`(service_role만)가 둥지의 연 시각을 발언의 게시 시각으로 옮기고, 닫힐 시각 · 닫힌 시각도 같은 만큼 옮겨요(12/10에 정한 '연 시각 = 게시 시각', `docs/decisions.md`). 운영자 '다시 열기'로 다시 연 둥지, 수집이 쉬는 사이 올라온 발언을 뒤늦게 연 둥지를 기준에 맞출 때 써요. 게시 시각을 같이 바꾸는 것은 목록에 날짜만 있는 정책브리핑 보도자료(`source_ref`가 `press-`로 시작)만, 같은 날(한국시간) 안 · 가져온 시각 전으로만 돼요(그 밖에는 `real_time_source` · `other_day` · `after_collected` · `future`로 거절). 옮긴 뒤 닫힐 시각이 지났으면 닫힌 둥지가 돼요(닫힌 시각 = 닫힐 시각, 33번 `open_past_nest`와 같은 모양). 세 번째 값이 true면 바꾸지 않고 어떻게 바뀔지만 돌려줘요. 채팅 · 투표 · 조치 줄은 옮기지도 지우지도 않고, 새 시각 밖에 남는 채팅 · 투표 줄 수(가상 이용자 / 그 밖)를 돌려줘요. 지우는 SQL 없음(drop · truncate · delete 없음). 웹은 적용 전후 모두 돌아가요(화면이 부르지 않는 함수). 임시 Postgres(PGlite)에서 시험 12개로 확인했어요(12/11: 다시 연 둥지, 24시간 넘은 둥지, 미리 보기, 보도자료 게시 시각, 거절 네 가지, 이미 맞는 둥지, 일찍 닫은 둥지, 권한). 적용한 때와 맞춘 둥지는 노션 개발 일지 12/11 줄에 적어요
51. `migrations/20261211110000_live_quotes_krx_change.sql` — 실시간 시세 등락률을 KRX 직전 종가 기준 SQL 계산으로(12/11 석이 요청). 새 함수 `live_quotes_krx(종목 id 목록)`가 `live_quotes` 줄에 직전 종가(`base_close`: `prices_daily`에서 받은 시각의 한국 날짜보다 앞선 마지막 종가)를 더하고, 등락률을 `round((현재가 ÷ 직전 종가 − 1) × 100, 2)`로 계산해요(직전 종가가 없으면 키움 값). `live_quotes()`도 모양은 그대로 두고 같은 등락률을 돌려줘요(`create or replace`). 12/11 10:18 정규장 대조에서 키움 등락률이 11종목 가운데 8종목에서 0.12∼1.36%p 어긋나서예요. `live_quotes` 표와 수집 명령은 그대로예요. 지우는 SQL 없어요
52. `migrations/20261212160000_crowd_viewed.sql` — 들렀다 간 가상 이용자를 조회수에만 남기기(12/12 석이 요청, 가안). `crowd_viewed(둥지, id 목록)`이 가상 이용자(`crowd_users`)를 열린 둥지의 `nest_views`에만 넣어요(지금 보는 사람 수에는 안 들어감). service_role만. 지우는 SQL 없음.

'시연용' 둥지의 채팅 · 벌점 · 조치 · 얼리기 기록을 비우던 `seed/clear_demo_chat.sql`도 12/9 그 둥지를 지우면서 같이 지웠어요.

섹터 DB 파일(`report/data/reference/`)이 바뀌면 `python3 supabase/seed/build_reference_sql.py`로 3번 파일을 다시 만들어요.

## 약속

- 구조를 바꾸는 방법은 하나예요: `supabase/migrations/`에 SQL 파일을 **새로** 더해요. 파일 이름은 `YYYYMMDDHHMMSS_무엇을_하는지.sql`.
- 이미 적용된 파일은 고치지 않아요. 고칠 것이 있으면 새 파일로 고쳐요.
- **적용은 관리자가 하거나, 관리자가 시키면 Claude가 해요.** Claude는 `main`에 합쳐진 파일만 위 순서대로 MCP로 돌리고, 지우는 SQL이 든 파일은 한 번 더 물어요(루트 `CLAUDE.md` 3절 4번).
- 테이블을 만들면 RLS(줄 단위 권한)를 켜요. 권한 정책이 없는 테이블을 화면에서 읽게 두지 않아요.
- 새 테이블은 GRANT도 함께 적어요. 이 프로젝트는 `anon`·`authenticated`에 권한을 자동으로 주지 않아요(12/6 확인). 정책과 같은 범위만 줘요.
- 채팅(`chat_messages`), 벌점, 조치 테이블은 화면이 직접 읽거나 쓰지 않아요. 서버 함수와 DB 함수만 다뤄요.
- 구조로 지키는 원칙: 신호는 건수 칸만 둬요(점수·확률 칸 없음). 투표와 신호는 서로 읽지 않아요. 종목마다 1표. 이용자의 성향을 담는 칸을 만들지 않아요.
- 지우는 SQL(`drop`, `truncate`, 조건 없는 `delete`)은 PR 글 맨 위에 크게 적어요.

## 테이블 계획 (노션 개발 페이지 15절. 가안)

- 1차(15): `sectors`, `stocks`, `markets`, `prices_daily`, `index_daily`, `statements`, `statement_sectors`, `reactions`, `nests`, `nest_sectors`, `nest_similar`, `nest_signals`, `profiles`, `holdings`, `votes`
- 2차(9): `disclosures`, `chat_messages`, `penalties`, `sanctions`, `nest_freezes`, `replay_queue`, `replay_fallback`, `pipeline_steps`, `app_settings`
- 여유(5): `scraps`, `nest_reads`, `notices`, `chat_feeds`, `chat_reports`

실제 구조는 이 목록이 아니라 `migrations/`의 파일이 기준이에요.

12/6에 바뀐 것(15절에는 아직 없어요): 비슷한 발언을 유형 라벨로 찾기로 해서 `statements`에 인물·주제·단계 칸, `statement_sectors`에 방향 칸, 둥지의 섹터마다 몇 번째에서 찾았는지(`match_level`) 칸이 필요해요. 임베딩 칸(`embedding`)과 pgvector는 쓰지 않아요. 15절의 `statements`에 있는 `direction`은 `statement_sectors`로 옮기고, 인물은 이미 있는 `country`·`speaker`와 겹치지 않게 하나로 정해요. 값 목록은 `report/CLAUDE.md`(초안).

## 참고

- 대시보드: https://supabase.com/dashboard/project/nrcpneanjwpgpgodbunt

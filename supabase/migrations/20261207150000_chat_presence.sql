-- 21. 채팅방에 지금 있는 사람 수(12/7 석이 요청)
-- 열린 둥지의 채팅 시트는 'nest:<id>:people' 비공개 채널에 들어와 있다고 알려요(Realtime Presence).
-- 알리는 내용은 로그인한 익명 이용자 id 하나뿐이고, 채팅 글은 이 채널로 오가지 않아요.
-- 비공개 채널이라 presence를 받고 알리는 정책이 있어야 해요. broadcast(채팅 알림)는 이 정책으로 열리지 않아요.
-- 지우는 SQL 없음.

create policy "둥지 채팅방 인원 받기" on realtime.messages
  for select to authenticated
  using (realtime.topic() like 'nest:%:people' and extension = 'presence');

create policy "둥지 채팅방 인원 알리기" on realtime.messages
  for insert to authenticated
  with check (realtime.topic() like 'nest:%:people' and extension = 'presence');

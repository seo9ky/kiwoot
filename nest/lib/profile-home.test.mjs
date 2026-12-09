// 가입 7 프로필 홈 시험. 돌리기: npm test (nest 폴더에서). 닉네임 · 제목 · 시각은 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { activityText, filterActivities, parseProfileHome } from "./profile-home.ts";

const RAW = {
  joined: true,
  nickname: "시험새",
  avatar: "face-03",
  chat_count: 2,
  feeds_received: 4,
  feed_badge: false,
  chats: [
    { nest_id: 7, title: "시험 둥지", body: "시험 글", state: "visible", deleted: false, at: "2026-12-07T05:00:00Z" },
    { nest_id: 7, title: "시험 둥지", body: null, state: "hidden", deleted: false, at: "2026-12-07T03:00:00Z" },
    { nest_id: 6, title: "다른 둥지", body: null, state: "visible", deleted: true, at: "2026-12-07T01:00:00Z" },
    { nest_id: null, title: "빠짐", at: "2026-12-07T01:00:00Z" },
    { nest_id: 5, title: "닫힌 둥지", body: null, state: "visible", deleted: false, closed: true, at: "2026-12-06T01:00:00Z" },
  ],
  votes: [{ nest_id: 6, title: "다른 둥지", stock: "시험전자", direction: "up", at: "2026-12-07T04:00:00Z" }],
};

test("DB 답을 시각 순서로 합쳐요", () => {
  const home = parseProfileHome(RAW);
  assert.equal(home.joined, true);
  assert.equal(home.avatar, "face-03");
  assert.equal(home.chatCount, 2);
  assert.equal(home.feedsReceived, 4);
  assert.deepEqual(home.activities.map((a) => a.kind), ["chat", "vote", "chat", "chat", "chat"]);
});

test("고를 수 없는 그림 이름은 버려요", () => {
  assert.equal(parseProfileHome({ ...RAW, avatar: "bird-01" }).avatar, null);
  assert.equal(parseProfileHome(null), null);
});

test("채팅 · 투표로 걸러요", () => {
  const list = parseProfileHome(RAW).activities;
  assert.equal(filterActivities(list, "all").length, 5);
  assert.equal(filterActivities(list, "chat").length, 4);
  assert.equal(filterActivities(list, "vote").length, 1);
});

test("가린 채팅 · 지운 채팅은 글을 보여 주지 않아요", () => {
  const [a, v, hidden, deleted] = parseProfileHome(RAW).activities;
  assert.equal(activityText(a), "시험 글");
  assert.equal(activityText(v), "시험전자 · 오른다에 투표했어요");
  assert.equal(activityText(hidden), "가린 채팅");
  assert.equal(activityText(deleted), "삭제된 채팅입니다");
});

test("닫힌 둥지의 채팅은 본인에게도 글을 보여 주지 않아요", () => {
  const closed = parseProfileHome(RAW).activities.at(-1);
  assert.equal(closed.closed, true);
  assert.equal(activityText(closed), "닫힌 둥지의 채팅이에요");
  assert.equal(activityText({ ...closed, body: "남은 글" }), "닫힌 둥지의 채팅이에요");
});

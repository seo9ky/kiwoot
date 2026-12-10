// 열린 둥지 다시 읽기(nest_live_stats) · 남의 조치 줄(nest_sanction_notes) 시험. 돌리기: npm test (nest 폴더에서)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  livePeople,
  mergeLiveTally,
  toLiveStats,
  toPastSanctions,
} from "./live-stats.ts";

const RAW = {
  nest_id: 7,
  closed: false,
  likes: 12,
  liked: true,
  scraps: "3",
  scrapped: false,
  chats: 40,
  feeds: 9,
  crowd_recent: 5,
  tally: [
    { stock_id: "005930", mine: "up", up: 4, down: 2, held: 1 },
    { stock_id: "000660", mine: null, up: 3, down: 3, held: 0 },
    { stock_id: 1, mine: "up", up: 1, down: 0 },
  ],
};

test("DB 답을 화면 모양으로 읽어요", () => {
  const s = toLiveStats(RAW);
  assert.ok(s);
  assert.equal(s.nestId, 7);
  assert.equal(s.likes, 12);
  assert.equal(s.liked, true);
  assert.equal(s.scraps, 3);
  assert.equal(s.crowdRecent, 5);
  assert.deepEqual(s.tally, [
    { stockId: "005930", mine: "up", up: 4, down: 2, held: 1 },
    { stockId: "000660", mine: null, up: 3, down: 3, held: 0 },
  ]);
});

test("모양이 다르면 null(화면은 예전 그대로)", () => {
  assert.equal(toLiveStats(null), null);
  assert.equal(toLiveStats([]), null);
  assert.equal(toLiveStats({ ...RAW, likes: undefined }), null);
  assert.equal(toLiveStats({ ...RAW, crowd_recent: -1 }), null);
});

test("열린 둥지는 내가 투표한 종목만 바꿔요", () => {
  const prev = { "005930": { mine: "up", up: 1, down: 0, held: 0 } };
  const next = mergeLiveTally(prev, toLiveStats(RAW).tally, true);
  assert.deepEqual(next["005930"], { mine: "up", up: 4, down: 2, held: 1 });
  assert.equal(next["000660"], undefined);
  // 바뀐 것이 없으면 같은 객체(다시 그리지 않게)
  assert.equal(mergeLiveTally(next, toLiveStats(RAW).tally, true), next);
  // 답에 없는 종목은 그대로
  assert.deepEqual(mergeLiveTally(prev, [], true), prev);
});

test("사람 수 = 들어와 있는 사람 + 최근 활동한 가상 이용자", () => {
  assert.equal(livePeople(2, 5), 7);
  assert.equal(livePeople(1, null), 1);
  assert.equal(livePeople(null, 5), null);
});

test("남의 조치 줄은 번호마다 한 줄, 시각 순서로", () => {
  const rows = toPastSanctions([
    { id: 2, kind: "stop", minutes: null, starts_at: "2026-12-10T01:02:00Z", by_reports: true, hits: [], mine: false },
    { id: 1, kind: "mute", minutes: 10, starts_at: "2026-12-10T01:01:00Z", by_reports: false, hits: ["outside_room"], mine: true },
    { id: 2, kind: "stop", minutes: null, starts_at: "2026-12-10T01:02:00Z", by_reports: true, hits: [], mine: false },
    { id: 3, kind: "mute", minutes: 5, starts_at: "모름" },
    { id: 4, kind: "week", minutes: null, starts_at: "2026-12-10T01:03:00Z", by_reports: false, hits: ["abuse_user"], mine: false },
    { id: 5, kind: "이상함", minutes: 1, starts_at: "2026-12-10T01:04:00Z" },
  ]);
  assert.deepEqual(
    rows.map((r) => [r.id, r.kind, r.minutes, r.byReports, r.mine]),
    [
      [1, "mute", 10, false, true],
      [2, "stop", null, true, false],
      [4, "week", null, false, false],
      [5, "mute", 1, false, false],
    ],
  );
  assert.deepEqual(rows[0].hits, ["outside_room"]);
  assert.deepEqual(toPastSanctions(null), []);
});

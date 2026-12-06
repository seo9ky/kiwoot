// 04 스토리 줄 규칙 시험. 돌리기: npm test (nest 폴더에서)
// 시각과 둥지는 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agoLabel,
  bubbleLines,
  remainingRatio,
  ringArc,
  splitStories,
  storyRing,
} from "./stories.ts";
import { addSeen, formatSeen, parseSeen } from "./seen.ts";

const NOW = new Date("2026-12-06T12:00:00Z");
const h = (hours) => new Date(NOW.getTime() + hours * 3600_000).toISOString();

test("열린 둥지와 5일 안에 닫힌 둥지만, 새것부터", () => {
  const nests = [
    { id: 1, openedAt: h(-2), closesAt: h(22), closedAt: null }, // 열림
    { id: 2, openedAt: h(-0.5), closesAt: h(23.5), closedAt: null }, // 열림(더 새것)
    { id: 3, openedAt: h(-30), closesAt: h(-6), closedAt: null }, // 시각이 지나 닫힘
    { id: 4, openedAt: h(-10), closesAt: h(14), closedAt: h(-1) }, // 운영자가 닫음
    { id: 5, openedAt: h(-24 * 7), closesAt: h(-24 * 6), closedAt: null }, // 6일 전에 닫힘 → 빠짐
  ];
  const { open, closed } = splitStories(nests, NOW);
  assert.deepEqual(open.map((n) => n.id), [2, 1]);
  assert.deepEqual(closed.map((n) => n.id), [4, 3]);
});

test("열린 뒤 지난 시간", () => {
  assert.equal(agoLabel(h(0), NOW), "방금");
  assert.equal(agoLabel(h(-29 / 60), NOW), "29분 전");
  assert.equal(agoLabel(h(-2.5), NOW), "2시간 전");
  assert.equal(agoLabel(h(-49), NOW), "2일 전");
});

test("남은 시간 비율", () => {
  assert.equal(remainingRatio({ openedAt: h(-6), closesAt: h(18), closedAt: null }, NOW), 0.75);
  assert.equal(remainingRatio({ openedAt: h(-6), closesAt: h(18), closedAt: h(-1) }, NOW), 0);
  assert.equal(remainingRatio({ openedAt: h(-30), closesAt: h(-6), closedAt: null }, NOW), 0);
});

test("말풍선: 마지막 섹터만 둘째 줄, 길면 한 줄에 하나씩", () => {
  assert.deepEqual(bubbleLines(["반도체"]), ["반도체"]);
  assert.deepEqual(bubbleLines(["반도체", "AI", "소프트웨어"]), ["반도체 · AI ·", "소프트웨어"]);
  assert.deepEqual(bubbleLines(["2차전지", "수소에너지"]), ["2차전지 ·", "수소에너지"]);
  assert.deepEqual(bubbleLines(["부동산", "은행", "건설"]), ["부동산 · 은행 ·", "건설"]);
  assert.deepEqual(bubbleLines(["디스플레이", "소프트웨어", "제약바이오"]), [
    "디스플레이 ·",
    "소프트웨어 ·",
    "제약바이오",
  ]);
  assert.deepEqual(bubbleLines([]), []);
});

test("테두리 호: 12시에서 시계 방향", () => {
  assert.deepEqual(ringArc(0), { kind: "none" });
  assert.deepEqual(ringArc(1), { kind: "full" });
  assert.equal(ringArc(0.25).d, "M 34 1.5 A 32.5 32.5 0 0 1 66.5 34");
  assert.equal(ringArc(0.75).d, "M 34 1.5 A 32.5 32.5 0 1 1 1.5 34");
});

test("테두리 모양: 들어가 봤으면 연회색", () => {
  assert.equal(storyRing(true, false), "open-unread");
  assert.equal(storyRing(false, false), "closed-unread");
  assert.equal(storyRing(true, true), "read");
  assert.equal(storyRing(false, true), "read");
});

test("읽음 쿠키", () => {
  assert.deepEqual(parseSeen(undefined), []);
  assert.deepEqual(parseSeen("3.2.x.-1.0.7"), [3, 2, 7]);
  assert.deepEqual(addSeen([3, 2, 1], 2), [2, 3, 1]);
  assert.equal(formatSeen(addSeen([], 5)), "5");
  assert.equal(addSeen(Array.from({ length: 100 }, (_, i) => i + 1), 500).length, 100);
});

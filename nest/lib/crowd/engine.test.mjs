// 가상 이용자 활동 엔진 계획 시험. 돌리기: npm test (nest 폴더에서).
// 기획서 3 · 4절의 약속(열린 둥지만, 바퀴 안 시각, 신호를 읽지 않음, 보통 글만, 모이는 남의 가상 글에만,
// 폭주 장면의 걸리는 글은 정한 구분으로 걸림)을 계획에서 확인해요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BURST, ENGINE, clampScale, feedsFor, nestPace, planBurst, planTick } from "./engine.ts";
import {
  BURST_REPEAT_LINES,
  FLAGGED_LINES,
  NEST_LINES,
  NEST_SECTOR_LINES,
  NEST_STOCK_LINES,
  ROOM_LINES,
  ROOM_STOCK_LINES,
  fillCrowdLine,
} from "./lines.ts";
import { applyRules } from "../keeper/rules.ts";

const readCsv = (path) => {
  const [head, ...rows] = readFileSync(new URL(path, import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .trim()
    .split(/\r?\n/);
  const cols = head.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").map((v, i) => [cols[i], v])));
};
const SECTORS = readCsv("../../../report/data/reference/sectors.csv").map((r) => r.name);
const STOCKS = readCsv("../../../report/data/reference/stocks.csv");

const isShown = (text) => applyRules(text).state === "shown";
const BOOK = {
  plain: NEST_LINES,
  sector: NEST_SECTOR_LINES,
  stock: NEST_STOCK_LINES,
  roomPlain: ROOM_LINES,
  roomStock: ROOM_STOCK_LINES,
  fill: fillCrowdLine,
  isShown,
};
const USERS = Array.from({ length: 300 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.parse("2026-12-11T01:00:00Z");

// 섹터 DB 파일의 종목 · 섹터로 열린 둥지를 만들어요. 시가총액은 줄 순서로 흉내 낸 값이에요(시험 안에서만).
function nestOf(id, { openedAgo = 3 * HOUR, closesIn = 21 * HOUR, stockCount = 20 } = {}) {
  const from = (id * 37) % (STOCKS.length - stockCount);
  return {
    id,
    openedAt: new Date(NOW - openedAgo).toISOString(),
    closesAt: new Date(NOW + closesIn).toISOString(),
    stocks: STOCKS.slice(from, from + stockCount).map((s, i) => ({ id: s.id, name: s.name, marketCap: (stockCount - i) * 1e9 })),
    sectors: SECTORS.slice(id % 59, (id % 59) + 2),
  };
}

const tick = (nests, extra = {}) => planTick({ now: NOW, nests, users: USERS, recent: [], scale: 1, book: BOOK, ...extra });

test("같은 둥지 · 같은 분은 늘 같은 계획이에요", () => {
  const nests = [nestOf(11), nestOf(12)];
  assert.deepEqual(tick(nests), tick(nests));
  assert.notDeepEqual(tick(nests), tick(nests, { now: NOW + MIN }));
});

test("모든 활동은 바퀴 안, 둥지가 닫히기 전이에요", () => {
  const nests = [nestOf(11), nestOf(12, { closesIn: 20_000 }), nestOf(13, { openedAgo: 5_000 })];
  for (let m = 0; m < 30; m++) {
    const now = NOW + m * MIN;
    for (const a of planTick({ now, nests, users: USERS, recent: [], scale: 3, book: BOOK })) {
      const n = nests.find((x) => x.id === a.nestId);
      assert.ok(a.at >= now && a.at < now + ENGINE.windowMs, "바퀴 안");
      assert.ok(a.at < Date.parse(n.closesAt) - 999, "닫히기 전");
      assert.ok(a.at > Date.parse(n.openedAt), "연 뒤");
    }
  }
});

test("닫힌(닫히는 시각이 지난) 둥지에는 아무것도 하지 않아요", () => {
  assert.equal(tick([nestOf(11, { closesIn: -MIN })]).length, 0);
});

test("빈도는 기획서 4절 범위예요: 채팅 1분 2~6줄(2시간 안 1.5배), 투표 1~4표", () => {
  const counts = { chat: 0, vote: 0, like: 0, scrap: 0 };
  const rounds = 200;
  for (let m = 0; m < rounds; m++)
    for (const a of planTick({ now: NOW + m * MIN, nests: [nestOf(11, { openedAgo: 5 * HOUR })], users: USERS, recent: [], scale: 1, book: BOOK }))
      if (a.kind in counts) counts[a.kind] += 1;
  const per = (k) => counts[k] / rounds;
  assert.ok(per("chat") >= 2 && per("chat") <= 6, `채팅 ${per("chat")}`);
  assert.ok(per("vote") >= 1 && per("vote") <= 4, `투표 ${per("vote")}`);
  assert.ok(per("like") * 10 >= 1 && per("like") * 10 <= 5, `하트(10분) ${per("like") * 10}`);
  assert.ok(per("scrap") * 10 <= 3, `스크랩(10분) ${per("scrap") * 10}`);
});

test("새 둥지는 처음 30분 동안 천천히 늘고, 2시간 안에는 더 많아요", () => {
  assert.ok(nestPace(NOW, NOW) < nestPace(NOW - 20 * MIN, NOW));
  assert.ok(nestPace(NOW - 20 * MIN, NOW) < nestPace(NOW - HOUR, NOW));
  assert.equal(nestPace(NOW - HOUR, NOW), ENGINE.earlyBoost);
  assert.equal(nestPace(NOW - 3 * HOUR, NOW), 1);
});

test("세기는 정한 범위로 잘라요", () => {
  assert.equal(clampScale(10), ENGINE.scale[1]);
  assert.equal(clampScale(0), ENGINE.scale[0]);
  assert.equal(clampScale("x"), 1);
});

test("채팅은 둥지 지킴이 규칙을 통과한 보통 글만이고, 같은 사람의 채팅은 1.5초 넘게 떨어져요", () => {
  const nests = [nestOf(11), nestOf(12), nestOf(13)];
  for (let m = 0; m < 40; m++) {
    const acts = planTick({ now: NOW + m * MIN, nests, users: USERS.slice(0, 4), recent: [], scale: 3, book: BOOK });
    const last = new Map();
    for (const a of acts) {
      if (a.kind !== "chat" && a.kind !== "room") continue;
      assert.equal(applyRules(a.body).state, "shown", a.kind);
      if (a.kind === "chat") {
        const prev = last.get(a.userId);
        if (prev !== undefined) assert.ok(a.at - prev >= ENGINE.sameUserGapMs);
        last.set(a.userId, a.at);
      }
    }
  }
});

test("가상 투표는 신호 건수를 읽지 않고, 시가총액 위쪽 종목에 더 많이 가요", () => {
  const nest = nestOf(11);
  const withSignals = { ...nest, stocks: nest.stocks.map((s) => ({ ...s, up_count: 9, down_count: 0, cases: 9 })) };
  assert.deepEqual(tick([nest]), tick([withSignals]));
  const per = new Map();
  let up = 0;
  let all = 0;
  for (let m = 0; m < 300; m++)
    for (const a of planTick({ now: NOW + m * MIN, nests: [nest], users: USERS, recent: [], scale: 3, book: BOOK }))
      if (a.kind === "vote") {
        per.set(a.stockId, (per.get(a.stockId) ?? 0) + 1);
        all += 1;
        if (a.direction === "up") up += 1;
      }
  const top = per.get(nest.stocks[0].id) ?? 0;
  const bottom = per.get(nest.stocks.at(-1).id) ?? 0;
  assert.ok(top > bottom * 2, `위 ${top} · 아래 ${bottom}`);
  assert.ok(up > 0 && up < all, "오른다 · 내린다가 섞여요");
});

test("모이는 남의 가상 글에, 정한 몫과 위 끝 안에서, 글이 올라온 뒤에 줘요", () => {
  let got = 0;
  for (let id = 1; id <= 2000; id++) {
    const chat = { id, nestId: 11, userId: USERS[id % 300], at: new Date(NOW).toISOString() };
    const feeds = feedsFor(chat, USERS);
    if (feeds.length > 0) got += 1;
    assert.ok(feeds.length <= ENGINE.feedMax);
    assert.equal(new Set(feeds.map((f) => f.userId)).size, feeds.length, "한 사람 1번");
    for (const f of feeds) {
      assert.notEqual(f.userId, chat.userId, "쓴 사람은 빼요");
      assert.ok(f.at >= NOW + ENGINE.feedDelayMs[0] && f.at <= NOW + ENGINE.feedDelayMs[1]);
    }
  }
  assert.ok(got / 2000 > 0.15 && got / 2000 < 0.25, `모이 받은 글 ${got / 2000}`);
});

test("지난 가상 글의 모이는 그 글이 받을 때가 이 바퀴에 들 때만 나와요(닫힌 둥지 글은 빼요)", () => {
  const chats = Array.from({ length: 300 }, (_, i) => ({ id: 5000 + i, nestId: 11, userId: USERS[i], at: new Date(NOW - 2 * MIN).toISOString() }));
  const acts = tick([nestOf(11)], { recent: chats });
  const feeds = acts.filter((a) => a.kind === "feed");
  assert.ok(feeds.length > 0);
  for (const f of feeds) {
    const c = chats.find((x) => x.id === f.messageId);
    assert.ok(feedsFor(c, USERS).some((p) => p.userId === f.userId && p.at === f.at));
  }
  assert.equal(tick([nestOf(12)], { recent: chats }).filter((a) => a.kind === "feed").length, 0);
});

test("폭주 장면: 40초 안에 12~15명이 25~30줄, 같은 글 4~6줄과 걸리는 글 3~4줄", () => {
  const flagged = FLAGGED_LINES.filter((l) => BURST.flaggedKinds.includes(l.kind)).map((l) => l.text);
  for (let k = 0; k < 20; k++) {
    const now = NOW + k * 997;
    const chats = planBurst({ now, nest: nestOf(11 + k), users: USERS, book: BOOK, repeatLines: BURST_REPEAT_LINES, flaggedLines: flagged });
    assert.ok(chats.length >= BURST.lines[0] - 2 && chats.length <= BURST.lines[1], `줄 ${chats.length}`);
    const people = new Set(chats.map((c) => c.userId));
    assert.ok(people.size >= BURST.users[0] && people.size <= BURST.users[1], `사람 ${people.size}`);
    for (const c of chats) assert.ok(c.at >= now && c.at < now + BURST.ms);
    const bad = chats.filter((c) => applyRules(c.body).state !== "shown");
    assert.ok(bad.length >= BURST.flagged[0] - 1 && bad.length <= BURST.flagged[1], `걸리는 글 ${bad.length}`);
    const repeat = chats.filter((c) => BURST_REPEAT_LINES.includes(c.body));
    assert.ok(repeat.length >= 3, `같은 글 ${repeat.length}`);
    // 걸리는 글은 정한 구분(리딩 · 외부 유도 · 투자 권유 · 연락처)의 글뿐이에요.
    for (const c of bad) assert.ok(flagged.includes(c.body));
  }
});

test("폭주 장면은 닫히기 전에 끝나요", () => {
  const nest = nestOf(11, { closesIn: 10_000 });
  for (const c of planBurst({ now: NOW, nest, users: USERS, book: BOOK, repeatLines: BURST_REPEAT_LINES, flaggedLines: [] }))
    assert.ok(c.at < NOW + 9_000);
});

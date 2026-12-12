// 가상 이용자 활동 엔진 계획 시험. 돌리기: npm test (nest 폴더에서).
// 기획서 3 · 4절의 약속(열린 둥지만, 바퀴 안 시각, 신호를 읽지 않음, 보통 글만, 모이는 남의 가상 글에만,
// 폭주 장면의 걸리는 글은 정한 구분으로 걸림)을 계획에서 확인해요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BURST,
  ENGINE,
  changeFor,
  chatAt,
  chatPoolOf,
  clampScale,
  dressFor,
  feedsFor,
  personaOf,
  talkPoolOf,
  troublemakersOf,
  hotRoomPoolOf,
  hotRoomRosterOf,
  nestPace,
  planBurst,
  planHotRooms,
  planTick,
  presenceOf,
  arriveOf,
  lateOnly,
  openingAt,
  rosterOf,
  visitorsOf,
} from "./engine.ts";
import {
  BURST_REPEAT_LINES,
  CROWD_FLAIRS,
  CROWD_TYPO_KEYS,
  NEST_CASUAL_LINES,
  NEST_BANMAL_LINES,
  NEST_SELF_LINES,
  NEST_THREADS,
  NEST_OPENING_LINES,
  NEST_OPENING_THREADS,
  NEST_NOT_EARLY,
  CROWD_SPAM_LINES,
  CROWD_SPAM_ONE_LINES,
  CROWD_SPAM_REPLIES,
  CROWD_TROLL_LINES,
  CROWD_TROLL_REPLIES,
  CROWD_FIGHTS,
  FLAGGED_LINES,
  NEST_LINES,
  NEST_SECTOR_LINES,
  NEST_STOCK_LINES,
  ROOM_LINES,
  ROOM_STOCK_LINES,
  EDIT_ADDONS,
  NEST_CHAT_DID,
  NEST_CHAT_FELT,
  NEST_CHAT_OPENERS,
  NEST_CHAT_TAILS,
  NEST_CHAT_WHEN,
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
// 12/10: 엮는 조각 · 고치기까지 쓰는 묶음(run.ts와 같아요)
const FULL = {
  ...BOOK,
  when: NEST_CHAT_WHEN,
  did: NEST_CHAT_DID,
  felt: NEST_CHAT_FELT,
  openers: NEST_CHAT_OPENERS,
  tails: NEST_CHAT_TAILS,
  editAddons: EDIT_ADDONS,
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
  const nests = [nestOf(11), nestOf(12, { closesIn: 30 * MIN })];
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

test("빈도(12/12 가안): 채팅 1분 0.06~0.16줄(처음 10분 15배 · 2시간 2.5배), 투표 0.3~1표", () => {
  const counts = { chat: 0, vote: 0, like: 0, scrap: 0 };
  const rounds = 200;
  for (let m = 0; m < rounds; m++)
    for (const a of planTick({ now: NOW + m * MIN, nests: [nestOf(11, { openedAgo: 5 * HOUR })], users: USERS, recent: [], scale: 1, book: BOOK }))
      if (a.kind in counts) counts[a.kind] += 1;
  const per = (k) => counts[k] / rounds;
  assert.ok(per("chat") >= ENGINE.chatPerMin[0] * 0.7 && per("chat") <= ENGINE.chatPerMin[1] * 1.3, `채팅 ${per("chat")}`);
  assert.ok(per("vote") >= ENGINE.votePerMin[0] * 0.7 && per("vote") <= ENGINE.votePerMin[1] * 1.3, `투표 ${per("vote")}`);
  assert.ok(per("like") * 10 >= 1 && per("like") * 10 <= 5, `하트(10분) ${per("like") * 10}`);
  assert.ok(per("scrap") * 10 <= 3, `스크랩(10분) ${per("scrap") * 10}`);
});

test("새 둥지는 발언 직후 10분이 가장 붐비고, 2시간 안에는 더 많아요", () => {
  assert.equal(nestPace(NOW, NOW), ENGINE.openBoost);
  assert.equal(nestPace(NOW - 9 * MIN, NOW), ENGINE.openBoost);
  assert.ok(nestPace(NOW - 20 * MIN, NOW) < nestPace(NOW, NOW));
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
  assert.ok(Math.abs(got / 2000 - ENGINE.feedShare) < 0.05, `모이 받은 글 ${got / 2000}`);
});

test("지난 가상 글의 모이는 그 글이 받을 때가 이 바퀴에 들 때만 나와요(닫힌 둥지 글은 빼요)", () => {
  const chats = Array.from({ length: 300 }, (_, i) => ({ id: 5000 + i, nestId: 11, userId: USERS[i], at: new Date(NOW - 2 * MIN).toISOString() }));
  const acts = tick([nestOf(11)], { recent: chats });
  const feeds = acts.filter((a) => a.kind === "feed");
  assert.ok(feeds.length > 0);
  for (const f of feeds) {
    const c = chats.find((x) => x.id === f.messageId);
    assert.ok(feedsFor(c, rosterOf(11, USERS)).some((p) => p.userId === f.userId && p.at === f.at), "그 둥지 무리에서");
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

// ── 12/10 석이 요청: 둥지마다 다른 글 · 참여자 50~200명 · 고친 글 · 지운 글 · 하트 오르내림 ──

test("둥지마다 가상 참여자 무리는 50~200명이고, 그 둥지의 활동은 무리만 해요", () => {
  const sizes = new Set();
  for (let id = 1; id <= 60; id++) {
    const roster = rosterOf(id, USERS);
    assert.ok(roster.length >= ENGINE.roster[0] && roster.length <= ENGINE.roster[1], `무리 ${roster.length}`);
    assert.equal(new Set(roster).size, roster.length);
    sizes.add(roster.length);
  }
  assert.ok(sizes.size > 20, "둥지마다 크기가 달라요");
  const nest = nestOf(11);
  const roster = new Set(rosterOf(11, USERS));
  for (let m = 0; m < 20; m++)
    for (const a of planTick({ now: NOW + m * MIN, nests: [nest], users: USERS, recent: [], scale: 2, book: FULL })) {
      if ("userId" in a) assert.ok(roster.has(a.userId), a.kind);
      if (a.kind === "seen") for (const u of a.userIds) assert.ok(roster.has(u));
    }
});

test("들어와 있는 사람은 무리 안에서 분마다 조금씩 바뀌고, 바퀴마다 한 번 남겨요", () => {
  const roster = rosterOf(12, USERS);
  const a = presenceOf(12, roster, 29_000_000);
  const b = presenceOf(12, roster, 29_000_001);
  assert.ok(a.length > 0 && a.length < roster.length * 0.3, `들어와 있는 사람 ${a.length}/${roster.length}`);
  const same = a.filter((u) => b.includes(u)).length;
  assert.ok(same > a.length * 0.7, "한 분 사이에 대부분 그대로");
  const seen = tick([nestOf(12)], { book: FULL }).filter((x) => x.kind === "seen");
  assert.equal(seen.length, 1);
});

test("한 둥지의 하루치 글은 서로 다 달라요(둥지마다 순서도 달라요)", () => {
  const nest = nestOf(15);
  const pool = chatPoolOf(nest, FULL);
  const seen = new Set();
  for (let n = 0; n < 1440 * ENGINE.chatSlots; n += 1) {
    const text = chatAt(nest.id, pool, FULL, n);
    assert.ok(!seen.has(text), `같은 글 ${n}`);
    seen.add(text);
  }
  const other = chatPoolOf(nestOf(16), FULL);
  const first = (id, p) => Array.from({ length: 20 }, (_, n) => chatAt(id, p, FULL, n)).join("|");
  assert.notEqual(first(15, pool), first(16, other));
});

test("엮은 글감은 모두 둥지 지킴이 규칙을 그대로 통과해요(섹터 62개 · 여러 종목 이름)", () => {
  for (let i = 0; i < SECTORS.length; i += 2) {
    const nest = { ...nestOf(20), sectors: SECTORS.slice(i, i + 2), stocks: STOCKS.slice(i * 20, i * 20 + 6).map((s, k) => ({ id: s.id, name: s.name, marketCap: (6 - k) * 1e9 })) };
    for (const text of chatPoolOf(nest, FULL))
      if (!isShown(text)) {
        // 이름 자체가 규칙에 걸리는 종목은 엔진이 보내기 전에 건너뛰어요. 이름 없는 조각은 걸리면 안 돼요.
        assert.ok(nest.stocks.some((s) => text.includes(s.name)), `걸린 글: ${text}`);
      }
  }
  for (const o of NEST_CHAT_OPENERS) for (const t of NEST_CHAT_TAILS) assert.ok(isShown(`${o}원문부터 읽어 봤는데 볼 게 꽤 많네요${t}`));
  for (const add of EDIT_ADDONS) assert.ok(isShown(`이번 발언은 어디서 처음 나온 거예요?${add}`), add);
});

test("엔진 글의 일부는 나중에 고치거나 지워요(지울 글에는 모이가 없어요)", () => {
  let edits = 0;
  let deletes = 0;
  for (let id = 1; id <= 4000; id++) {
    const chat = { id, nestId: 11, userId: USERS[id % 300], at: new Date(NOW).toISOString(), body: "원문 먼저 읽고 왔어요" };
    const c = changeFor(chat, FULL);
    if (!c) continue;
    if (c.kind === "edit") {
      edits += 1;
      assert.ok(c.body.startsWith(chat.body) && c.body !== chat.body);
      assert.ok(c.at >= NOW + ENGINE.editDelayMs[0] && c.at <= NOW + ENGINE.editDelayMs[1]);
    } else {
      deletes += 1;
      assert.ok(c.at >= NOW + ENGINE.deleteDelayMs[0] && c.at <= NOW + ENGINE.deleteDelayMs[1]);
    }
  }
  assert.ok(Math.abs(edits / 4000 - ENGINE.editShare) < 0.015, `고친 몫 ${edits / 4000}`);
  assert.ok(Math.abs(deletes / 4000 - ENGINE.deleteShare) < 0.012, `지운 몫 ${deletes / 4000}`);
  const chats = Array.from({ length: 400 }, (_, i) => ({ id: 9000 + i, nestId: 11, userId: rosterOf(11, USERS)[i % 50], at: new Date(NOW - 90_000).toISOString(), body: "원문 먼저 읽고 왔어요" }));
  const acts = tick([nestOf(11)], { recent: chats, book: FULL });
  const deleted = new Set(acts.filter((a) => a.kind === "delete").map((a) => a.messageId));
  assert.ok(acts.some((a) => a.kind === "edit") || deleted.size > 0);
  for (const a of acts) if (a.kind === "feed") assert.ok(!deleted.has(a.messageId) && changeFor(chats.find((c) => c.id === a.messageId), FULL)?.kind !== "delete");
});

test("하트는 오르내려요: 열린 둥지는 거두기를 섞어요", () => {
  let up = 0;
  let down = 0;
  for (let m = 0; m < 60; m++) {
    for (const a of planTick({ now: NOW + m * MIN, nests: [nestOf(11)], users: USERS, recent: [], scale: 1, book: FULL })) {
      if (a.kind === "like") up += 1;
      else if (a.kind === "unlike") down += 1;
    }
  }
  assert.ok(up > down && down > 0, `더함 ${up} · 거둠 ${down}`);
});

test("닫힌 둥지는 건드리지 않아요: 활동은 열린 둥지에만, 닫히기 전 시각에만", () => {
  const nests = [nestOf(11), nestOf(12, { closesIn: 30 * MIN })];
  for (let m = 0; m < 60; m++) {
    for (const a of planTick({ now: NOW + m * MIN, nests, users: USERS, recent: [], scale: 2, book: FULL })) {
      assert.ok(a.nestId === 11 || a.nestId === 12, `둥지 ${a.nestId}`);
      const n = nests.find((x) => x.id === a.nestId);
      assert.ok(a.at < Date.parse(n.closesAt), "닫힌 뒤 시각");
    }
  }
});

// ── 04 '실시간 인기 채팅방'의 종목방(12/10) ─────────────────────────

const HOT = ["K0001", "K0002", "U0001"].map((id) => {
  const row = STOCKS.find((r) => r.id === id);
  return { id, name: row.name, sector: row.sector };
});

test("04 종목방: 둥지가 없어도 목록의 방에만 · 바퀴 안 시각 · 보통 글만", () => {
  const actions = planTick({ now: NOW, nests: [], users: USERS, recent: [], scale: 1, book: FULL, hotRooms: HOT });
  const rooms = actions.filter((a) => a.kind === "room");
  assert.ok(rooms.length > 0);
  assert.equal(actions.length, rooms.length);
  for (const a of rooms) {
    assert.ok(HOT.some((r) => r.id === a.stockId));
    assert.ok(a.at >= NOW && a.at < NOW + ENGINE.windowMs);
    assert.ok(isShown(a.body), a.body);
    assert.ok(hotRoomRosterOf(a.stockId, USERS).includes(a.userId));
  }
});

test("04 종목방: 한 방에서 묶음을 다 쓰기 전에는 같은 글이 다시 나오지 않아요", () => {
  const room = HOT[0];
  const pool = hotRoomPoolOf(room, FULL);
  assert.ok(pool.length >= 30, `묶음 ${pool.length}개`);
  const bodies = [];
  for (let m = 0; bodies.length < pool.length && m < 600; m++) {
    const acts = planHotRooms({ now: NOW + m * MIN, nests: [], users: USERS, recent: [], scale: 3, book: FULL, hotRooms: [room] });
    for (const a of acts) bodies.push(a.body);
  }
  const head = bodies.slice(0, Math.min(bodies.length, Math.floor(pool.length / 2)));
  assert.equal(new Set(head).size, head.length);
});

test("04 종목방: 같은 분은 늘 같은 계획, 방이 없으면 아무것도 안 해요", () => {
  const input = { now: NOW, nests: [], users: USERS, recent: [], scale: 1, book: FULL, hotRooms: HOT };
  assert.deepEqual(planHotRooms(input), planHotRooms(input));
  assert.deepEqual(planHotRooms({ ...input, hotRooms: [] }), []);
});

// ── 12/10 오후: 실제 커뮤니티처럼(말투 · 몰리는 대화 · 오타 고치기 · 다시 올리기 · 말썽 계정) ──────────────

const REAL = {
  ...FULL,
  casual: NEST_CASUAL_LINES,
  flairs: CROWD_FLAIRS,
  typoKeys: CROWD_TYPO_KEYS,
  flagged: FLAGGED_LINES.map((l) => l.text),
};
const FLAGGED_TEXTS = new Set(REAL.flagged);

test("사람마다 말투가 늘 같고, 버릇은 그 사람 묶음에서만 붙어요", () => {
  const seen = new Set();
  for (const u of USERS) {
    const p = personaOf(u, REAL);
    assert.deepEqual(p, personaOf(u, REAL));
    assert.ok(p.flair >= 0 && p.flair < CROWD_FLAIRS.length);
    assert.ok(p.interest >= 0 && p.interest < ENGINE.talkStocks);
    seen.add(p.flair);
  }
  assert.equal(seen.size, CROWD_FLAIRS.length);
  let i = 0;
  const rand = () => ((i = (i * 9301 + 49297) % 233280) / 233280);
  for (const u of USERS.slice(0, 60)) {
    const set = CROWD_FLAIRS[personaOf(u, REAL).flair];
    for (let k = 0; k < 10; k++) {
      const out = dressFor("원문부터 읽어 봤는데 볼 게 꽤 많네요", u, REAL, rand);
      const tail = out.slice("원문부터 읽어 봤는데 볼 게 꽤 많네요".length);
      assert.ok(tail === "" || set.includes(tail), `${u}: ${tail}`);
      assert.ok(isShown(out));
    }
  }
});

test("보통 바퀴의 채팅은 몰렸다 끊기고, 일상 글 · 버릇 · 오타가 섞여요", () => {
  const nests = [nestOf(31), nestOf(32), nestOf(33)];
  let chats = 0;
  let casual = 0;
  let typo = 0;
  let close = 0;
  let pairs = 0;
  // 12/12: 1분에 0.1줄 안팎이라 세기 3으로 길게 돌리고, 두 줄 넘게 나온 바퀴에서만 붙은 짝을 세요
  for (let m = 0; m < 600; m++) {
    const acts = planTick({ now: NOW + m * MIN, nests, users: USERS, recent: [], scale: 3, book: REAL });
    for (const a of acts) {
      if (a.kind !== "chat" || FLAGGED_TEXTS.has(a.body)) continue;
      chats += 1;
      assert.equal(applyRules(a.body).state, "shown", a.body);
      if (NEST_CASUAL_LINES.some((t) => a.body.includes(t))) casual += 1;
      if (CROWD_TYPO_KEYS.some((k) => a.body.endsWith(k))) typo += 1;
    }
  }
  assert.ok(casual > 0, "일상 글");
  assert.ok(typo / chats > 0.02 && typo / chats < 0.07, `오타 몫 ${typo / chats}`);
  // 고르게 흩으면 50초에 4줄일 때 5초 안에 붙는 짝은 드물어요. 몰리면 많아요.
  // 몰림은 한 바퀴에 여러 줄이 나오는 때(발언 직후 10분)에 봐요. 12/12부터 보통 때는 한 바퀴에 0~1줄이에요
  const fresh = [nestOf(31, { openedAgo: 0 }), nestOf(32, { openedAgo: 0 }), nestOf(33, { openedAgo: 0 })];
  for (let m = 0; m < 10; m++) {
    const acts = planTick({ now: NOW + m * MIN, nests: fresh, users: USERS, recent: [], scale: 3, book: REAL });
    for (const n of fresh) {
      const at = acts.filter((a) => a.kind === "chat" && a.nestId === n.id && !FLAGGED_TEXTS.has(a.body)).map((a) => a.at).sort((x, y) => x - y);
      for (let k = 1; k < at.length; k++) {
        pairs += 1;
        if (at[k] - at[k - 1] < 5_000) close += 1;
      }
    }
  }
  assert.ok(pairs >= 10 && close / pairs > 0.35, `붙은 짝 ${close}/${pairs}`);
});

test("오타 낸 글은 몇 초 뒤 자판 글자를 떼어 고치고, 지운 글 일부는 같은 글로 다시 올려요", () => {
  const typo = { id: 77, nestId: 11, userId: USERS[3], at: new Date(NOW).toISOString(), body: "원문 먼저 읽고 왔어요ㅇ" };
  const fix = changeFor(typo, REAL);
  assert.equal(fix?.kind, "edit");
  assert.equal(fix.body, "원문 먼저 읽고 왔어요");
  assert.ok(fix.at >= NOW + ENGINE.typoFixMs[0] && fix.at <= NOW + ENGINE.typoFixMs[1]);
  let deletes = 0;
  let reposts = 0;
  for (let id = 1; id <= 6000; id++) {
    const c = changeFor({ id, nestId: 11, userId: USERS[id % 300], at: new Date(NOW).toISOString(), body: "원문 먼저 읽고 왔어요" }, REAL);
    if (c?.kind !== "delete") continue;
    deletes += 1;
    if (c.repost) {
      reposts += 1;
      assert.equal(c.repost.body, "원문 먼저 읽고 왔어요");
      assert.ok(c.repost.at >= c.at + ENGINE.repostDelayMs[0] && c.repost.at <= c.at + ENGINE.repostDelayMs[1]);
    }
  }
  assert.ok(reposts > 0 && Math.abs(reposts / deletes - ENGINE.repostShare) < 0.15, `${reposts}/${deletes}`);
  // 다시 올리는 글은 쓴 사람이 그 바퀴 안에 보내요.
  const chats = Array.from({ length: 3000 }, (_, i) => ({ id: 20000 + i, nestId: 11, userId: rosterOf(11, USERS)[i % 50], at: new Date(NOW - 150_000).toISOString(), body: "원문 먼저 읽고 왔어요" }));
  const acts = tick([nestOf(11)], { recent: chats, book: REAL });
  const again = acts.filter((a) => a.kind === "chat" && a.body === "원문 먼저 읽고 왔어요");
  assert.ok(again.length > 0);
  for (const a of again) assert.ok(a.at >= NOW && a.at < NOW + ENGINE.windowMs);
});

test("말썽 계정: 날마다 8명, 가끔 걸리는 글을 보내고 그 둥지 무리 안에서만 보내요", () => {
  const today = troublemakersOf(NOW, USERS);
  assert.equal(today.length, ENGINE.troublemakers);
  assert.deepEqual(today, troublemakersOf(NOW + 3 * HOUR, USERS));
  assert.notDeepEqual(today, troublemakersOf(NOW + 24 * HOUR, USERS));
  const nests = Array.from({ length: 10 }, (_, i) => nestOf(40 + i));
  let flagged = 0;
  for (let m = 0; m < 300; m++) {
    const acts = planTick({ now: NOW + m * MIN, nests, users: USERS, recent: [], scale: 1, book: REAL });
    for (const a of acts) {
      if (a.kind !== "chat" || !FLAGGED_TEXTS.has(a.body)) continue;
      flagged += 1;
      assert.ok(troublemakersOf(NOW + m * MIN, USERS).includes(a.userId));
      assert.ok(rosterOf(a.nestId, USERS).includes(a.userId));
      assert.notEqual(applyRules(a.body).state, "shown");
    }
  }
  // 둥지 10개 × 300분 × 0.012 ≈ 36(무리에 말썽 계정이 없는 둥지는 빠져요)
  assert.ok(flagged >= 10 && flagged <= 60, `걸리는 글 ${flagged}`);
  // 묶음을 넘기지 않으면 보내지 않아요(폭주 장면 밖에서는 보통 글만이던 예전 그대로).
  for (let m = 0; m < 60; m++)
    for (const a of planTick({ now: NOW + m * MIN, nests, users: USERS, recent: [], scale: 1, book: FULL }))
      if (a.kind === "chat") assert.equal(applyRules(a.body).state, "shown");
});

test("관심 종목 이름이 든 글은 그 종목에 관심 있는 사람이 쓰는 일이 많아요", () => {
  const nest = nestOf(51);
  const talk = nest.stocks.slice(0, ENGINE.talkStocks).map((s) => fillCrowdLine("{stock}", { stock: s.name }));
  let named = 0;
  let fans = 0;
  for (let m = 0; m < 600; m++)
    for (const a of planTick({ now: NOW + m * MIN, nests: [nest], users: USERS, recent: [], scale: 3, book: REAL })) {
      if (a.kind !== "chat") continue;
      const k = talk.findIndex((n) => a.body.includes(n));
      if (k < 0) continue;
      named += 1;
      if (personaOf(a.userId, REAL).interest === k) fans += 1;
    }
  assert.ok(named > 20);
  assert.ok(fans / named > 0.5, `${fans}/${named}`);
});

// ── 12/10 오후: 존댓말 · 반말 · 혼잣말 · 몇 명이 함께 나누는 대화 ────────────────────────────

const TALKY = { ...REAL, banmal: NEST_BANMAL_LINES, self: NEST_SELF_LINES, threads: NEST_THREADS };

test("사람마다 말하는 방식(존댓말 · 반말 · 혼잣말)이 정해지고, 그 사람의 글은 그 방식 묶음에서 와요", () => {
  const counts = { polite: 0, banmal: 0, self: 0 };
  for (const u of USERS) counts[personaOf(u, TALKY).register] += 1;
  for (const [k, share] of Object.entries(ENGINE.registerShare)) assert.ok(Math.abs(counts[k] / USERS.length - share) < 0.08, `${k} ${counts[k]}`);
  const nest = nestOf(61);
  const banmal = new Set(talkPoolOf(nest, NEST_BANMAL_LINES, TALKY));
  const self = new Set(talkPoolOf(nest, NEST_SELF_LINES, TALKY));
  const core = (body) => {
    let b = body;
    for (const k of CROWD_TYPO_KEYS) if (b.endsWith(k)) b = b.slice(0, -1);
    return b;
  };
  const inPool = (pool, body) => [...pool].some((t) => core(body).includes(t));
  const seen = { polite: 0, banmal: 0, self: 0 };
  for (let m = 0; m < 600; m++)
    for (const a of planTick({ now: NOW + m * MIN, nests: [nest], users: USERS, recent: [], scale: 3, book: TALKY })) {
      if (a.kind !== "chat" || FLAGGED_TEXTS.has(a.body)) continue;
      assert.equal(applyRules(a.body).state, "shown", a.body);
      const reg = personaOf(a.userId, TALKY).register;
      if (reg === "banmal" && inPool(banmal, a.body)) seen.banmal += 1;
      if (reg === "self" && inPool(self, a.body)) seen.self += 1;
      if (reg === "polite" && !inPool(banmal, a.body) && !inPool(self, a.body)) seen.polite += 1;
    }
  assert.ok(seen.polite > 50 && seen.banmal > 20 && seen.self > 15, JSON.stringify(seen));
});

test("대본 대화: 서로 다른 사람들이 대본 순서대로 몇 초 간격으로, 같은 이름으로 말해요", () => {
  const nest = nestOf(62);
  let threads = 0;
  for (let m = 0; m < 600; m++) {
    const acts = planTick({ now: NOW + m * MIN, nests: [nest], users: USERS, recent: [], scale: 1, book: TALKY }).filter((a) => a.kind === "chat");
    for (const script of NEST_THREADS) {
      const first = script[0].text;
      const starts = acts.filter((a) => {
        const re = new RegExp("^" + first.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\\\{(stock|sector)\\\}|\{(stock|sector)\}/g, ".+") + "$");
        return re.test(a.body);
      });
      for (const s of starts) {
        threads += 1;
        // 뒤 마디들이 그 뒤에 차례로 와요(바퀴 끝을 넘으면 거기서 멈춤)
        let prev = s;
        const cast = new Map([[0, s.userId]]);
        for (let k = 1; k < script.length; k++) {
          const next = acts.find((a) => a.at > prev.at && a.at - prev.at <= ENGINE.threadGapMs[1] + ENGINE.sameUserGapMs && (script[k].text.includes("{") || a.body === script[k].text));
          if (!next) break;
          if (cast.has(script[k].who)) assert.equal(next.userId, cast.get(script[k].who), script[k].text);
          else {
            assert.ok(![...cast.values()].includes(next.userId), "같은 사람이 두 역을 맡지 않아요");
            cast.set(script[k].who, next.userId);
          }
          prev = next;
        }
      }
    }
  }
  // 600분 × 0.08 ≈ 48(연 지 30분 안은 천천히)
  assert.ok(threads >= 20 && threads <= 90, `대화 ${threads}`);
});

// ── 12/10 오후: 말썽 장면(도배 · 어그로 · 시비) ────────────────────────────

const SCENES = {
  ...TALKY,
  spam: CROWD_SPAM_LINES,
  spamOne: CROWD_SPAM_ONE_LINES,
  spamReplies: CROWD_SPAM_REPLIES,
  troll: CROWD_TROLL_LINES,
  trollReplies: CROWD_TROLL_REPLIES,
  fights: CROWD_FIGHTS,
};

test("말썽 장면: 말썽은 그날의 말썽 계정이, 도배는 같은 글을 1.3초 넘는 간격으로, 신고는 본 사람 셋이 해요", () => {
  const counts = { spam: 0, troll: 0, fight: 0, reported: 0 };
  let dropped = 0;
  let total = 0;
  for (let m = 0; m < 900; m++) {
    const now = NOW + m * MIN;
    const bad = new Set(troublemakersOf(now, USERS));
    const nests = [nestOf(71), nestOf(72), nestOf(73)];
    const before = planTick({ now, nests, users: USERS, recent: [], scale: 1, book: TALKY });
    const acts = planTick({ now, nests, users: USERS, recent: [], scale: 1, book: SCENES });
    // 다른 활동은 그대로예요(따로 씨앗). 같은 사람 채팅 사이 1.5초 맞추기로 시각이 밀리거나 바퀴 끝을 넘어 빠질 수 있어요.
    const shape = (list) => list.filter((a) => a.kind !== "seen").map((a) => JSON.stringify({ ...a, at: 0 }));
    const old = shape(before);
    const was = new Set(old);
    const kept = shape(acts.filter((a) => !a.quiet));
    for (const k of kept) assert.ok(was.has(k), k);
    dropped += old.length - kept.length;
    total += old.length;
    const quiet = acts.filter((a) => a.quiet);
    for (const a of quiet) {
      assert.equal(a.kind, "chat");
      assert.ok(a.at >= now && a.at < now + ENGINE.windowMs, "바퀴 안");
      if (a.reportBy) {
        counts.reported += 1;
        assert.equal(a.reportBy.length, ENGINE.reporters);
        assert.ok(!a.reportBy.includes(a.userId), "자기 글은 신고하지 않아요");
        assert.ok(bad.has(a.userId), "신고받는 글은 말썽 계정의 글");
        for (const u of a.reportBy) assert.ok(!bad.has(u));
      }
    }
    for (const nest of nests) {
      const mine = quiet.filter((a) => a.nestId === nest.id).sort((x, y) => x.at - y.at);
      // 도배: 같은 사람 · 같은 글이 이어서
      const byKey = new Map();
      for (const a of mine) {
        const k = `${a.userId}|${a.body}`;
        byKey.set(k, [...(byKey.get(k) ?? []), a]);
      }
      for (const [k, list] of byKey) {
        if (list.length < 2) continue;
        counts.spam += 1;
        assert.ok(bad.has(list[0].userId), k);
        for (let i = 1; i < list.length; i++) assert.ok(list[i].at - list[i - 1].at >= ENGINE.spamGapMs[0], k);
        const one = CROWD_SPAM_ONE_LINES.includes(list[0].body);
        assert.ok(one ? list.length <= 3 : list.length >= ENGINE.spamCount[0] && list.length <= ENGINE.spamCount[1], k);
      }
      if (mine.some((a) => CROWD_TROLL_LINES.some((l) => l.text === a.body))) counts.troll += 1;
      if (mine.some((a) => CROWD_FIGHTS.some((sc) => sc.some((t) => t.who === 0 && !t.text.includes("{") && t.text === a.body)))) counts.fight += 1;
      // 대본 속 말썽 계정의 마디는 말썽 계정이 해요.
      for (const a of mine)
        if (CROWD_FIGHTS.some((sc) => sc.some((t) => t.who === 0 && !t.text.includes("{") && t.text === a.body)))
          assert.ok(bad.has(a.userId), a.body);
    }
  }
  // 900분 × 둥지 3개 × 빠르기(연 지 3시간 · 시각에 따라 1보다 작음) 어림: 도배 · 시비 10쯤 · 어그로 20쯤
  assert.ok(counts.spam >= 3 && counts.spam <= 40, JSON.stringify(counts));
  assert.ok(counts.troll >= 8 && counts.troll <= 60, JSON.stringify(counts));
  assert.ok(counts.fight >= 3 && counts.fight <= 40, JSON.stringify(counts));
  assert.ok(counts.reported >= 10, JSON.stringify(counts));
  assert.ok(dropped / total < 0.01, `빠진 활동 ${dropped}/${total}`);
});

// 종목방 '지금 참여중'(12/10 저녁): 무리 안에서만, 같은 분이면 같고, 분이 바뀌면 사람이 들고 나요
test("종목방 들어와 있는 사람은 방 무리 안에서 분마다 바뀌어요", async () => {
  const { roomPresenceOf, hotRoomRosterOf } = await import("./engine.ts");
  const users = Array.from({ length: 300 }, (_, i) => `u${String(i).padStart(3, "0")}`);
  const roster = new Set(hotRoomRosterOf("K0001", users));
  const m = 29_000_000 + 600; // 서울 낮
  const a = roomPresenceOf("K0001", users, m);
  assert.deepEqual(a, roomPresenceOf("K0001", users, m));
  assert.ok(a.length > 0 && a.every((u) => roster.has(u)));
  const counts = new Set(Array.from({ length: 30 }, (_, k) => roomPresenceOf("K0001", users, m + k).length));
  assert.ok(counts.size > 1);
});

// ── 12/11: 발언 직후 10분(가장 붐비고, 그때 맞는 글로) ────────────────────────────

const OPENING = { ...TALKY, opening: NEST_OPENING_LINES, openingThreads: NEST_OPENING_THREADS, notEarly: NEST_NOT_EARLY };

test("발언 직후: 사람은 조금씩 들어오고, 채팅은 열자마자 많고, 이어 말하는 글이 없어요", () => {
  const opened = NOW;
  const nest = nestOf(71, { openedAgo: 0 });
  nest.openedAt = new Date(opened).toISOString();
  const roster = rosterOf(71, USERS, nest.sectors);
  const minute0 = Math.floor(opened / MIN);
  // 들어와 있는 사람: 열린 분에는 적고, 10분 뒤에는 원래 몫이에요.
  assert.ok(arriveOf(opened, minute0) < 0.2 && arriveOf(opened, minute0 + 10) === 1);
  const first = presenceOf(71, roster, minute0, undefined, opened).length;
  const later = presenceOf(71, roster, minute0 + 15, undefined, opened).length;
  assert.ok(first * 3 < later, `${first} → ${later}`);
  // 채팅: 세기 0.5에서 처음 3분에 7줄 넘게, 처음 10분에 이어 말하는 글은 없어요.
  const pool = new Set(talkPoolOf(nest, NEST_OPENING_LINES, OPENING));
  let early3 = 0;
  let threadSeen = false;
  for (let m = 0; m < 10; m++) {
    const now = opened + m * MIN + 1_500;
    for (const a of planTick({ now, nests: [nest], users: USERS, recent: [], scale: 0.5, book: OPENING })) {
      if (a.kind !== "chat" || FLAGGED_TEXTS.has(a.body)) continue;
      assert.ok(!lateOnly(a.body, OPENING), `${m}분: ${a.body}`);
      if (m < 3) early3 += 1;
      if (NEST_OPENING_THREADS.some((sc) => a.body === fillCrowdLine(sc[1].text, {}))) threadSeen = true;
      if (m < ENGINE.openOnlyMin && [...pool].some((t) => a.body.includes(t))) continue;
      if (m < ENGINE.openOnlyMin) {
        // 처음 몇 분의 글은 발언 직후 글이거나 발언 직후 대화예요(말썽 장면 · 대화 대본 빼고).
        const turn = [...NEST_OPENING_THREADS, ...NEST_THREADS].flat().some((t) => a.body.startsWith((fillCrowdLine(t.text, {}) ?? "").slice(0, 4)));
        assert.ok(turn || !FLAGGED_TEXTS.has(a.body), a.body);
      }
    }
  }
  assert.ok(early3 >= 4, `처음 3분 ${early3}줄`); // 12/12: 하루 줄 수를 줄여 기대값도 7 → 4
  assert.ok(threadSeen, "두 번째 분의 발언 직후 대화");
});

test("발언 직후 글감이 없으면 예전처럼 같은 글감에서 골라요", () => {
  const nest = nestOf(72, { openedAgo: MIN });
  const a = planTick({ now: NOW, nests: [nest], users: USERS, recent: [], scale: 1, book: TALKY });
  assert.ok(a.some((x) => x.kind === "chat"));
});

test("발언 직후 글: 서로 다른 번호는 서로 다른 글이에요(같은 글이 두 번 나오지 않게)", () => {
  const nest = nestOf(73, { openedAgo: 0 });
  const pool = talkPoolOf(nest, NEST_OPENING_LINES, OPENING);
  const seen = new Set();
  // 엔진이 쓰는 번호 그대로(planTick openCore): 10분치 모든 칸 + 바꿔 넣는 칸
  const S = ENGINE.chatSlots;
  const ats = [];
  for (let m = 0; m < 10; m++)
    for (let i = 0; i < S; i++) {
      ats.push(i < ENGINE.openStride ? m * ENGINE.openStride + i : 1000 + m * S + i);
      ats.push(2000 + m * S + i);
    }
  for (const at of ats) {
    const t = openingAt(73, pool, OPENING, at);
    assert.ok(!seen.has(t), `${at}: ${t}`);
    seen.add(t);
  }
});

test("발언 직후 10분 계획에 똑같은 글이 두 번 나오지 않아요", () => {
  const opened = NOW;
  for (const [id, scale] of [[74, 1], [75, 3], [76, 0.5], [77, 3], [78, 2], [79, 1]]) {
    const nest = nestOf(id, { openedAgo: 0 });
    const bodies = [];
    for (let m = 0; m < 10; m++)
      for (const a of planTick({ now: opened + m * MIN + 1_500, nests: [nest], users: USERS, recent: [], scale, book: OPENING }))
        if (a.kind === "chat" && !a.quiet) bodies.push(a.body);
    const dup = bodies.filter((b, i) => bodies.indexOf(b) !== i);
    assert.equal(dup.length, 0, dup.join(" / "));
  }
});

test("들른 사람(조회수)은 늘 지금 들어와 있는 사람보다 많고, 시간이 갈수록 늘어 무리 전체가 돼요(12/12)", () => {
  for (const id of [11, 12, 13, 14, 15]) {
    const roster = rosterOf(id, USERS);
    const base = 29_000_000;
    for (const m of [2, 5, 30, 120, 600]) {
      const present = presenceOf(id, roster, base + m, undefined, (base) * 60_000);
      const seen = visitorsOf(id, roster, m);
      assert.ok(seen.length > present.length, `둥지 ${id} ${m}분: 조회 ${seen.length} · 지금 ${present.length}`);
    }
    assert.ok(visitorsOf(id, roster, 30).length <= visitorsOf(id, roster, 600).length);
    assert.ok(visitorsOf(id, roster, 1440).length > roster.length * 0.9);
  }
});

test("엔진은 바퀴마다 들른 사람을 view로 남기고, 그 사람들은 둥지 무리 안에 있어요(12/12)", () => {
  const roster = new Set(rosterOf(12, USERS));
  const views = tick([nestOf(12)], { book: FULL }).filter((x) => x.kind === "view");
  assert.ok(views.length <= 1);
  for (const v of views) for (const u of v.userIds) assert.ok(roster.has(u));
});

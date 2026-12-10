// 닫힌 둥지 · 종목방 채우기 계획 시험. 돌리기: npm test (nest 폴더에서).
// 기획서 5 · 7절의 약속(시각은 열려 있던 때 안, 한 사람 1표, 신호를 읽지 않음, 보통 글만)을 계획에서 확인해요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BACKFILL, byMarketCap, planNest, planPeople, planRoom, planVoteTopUp } from "./backfill.ts";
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
  return rows.map((r) =>
    Object.fromEntries(r.split(",").map((v, i) => [cols[i], v])),
  );
};
const SECTORS = readCsv("../../../report/data/reference/sectors.csv").map((r) => r.name);
const STOCKS = readCsv("../../../report/data/reference/stocks.csv");

const isShown = (text) => applyRules(text).state === "shown";
const NEST_BOOK = {
  plain: NEST_LINES,
  sector: NEST_SECTOR_LINES,
  stock: NEST_STOCK_LINES,
  fill: fillCrowdLine,
  isShown,
};
const ROOM_BOOK = { plain: ROOM_LINES, stock: ROOM_STOCK_LINES, fill: fillCrowdLine, isShown };

// 가상 이용자 id 300개(모양만 uuid)
const USERS = Array.from(
  { length: 300 },
  (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
);
const HOUR = 3_600_000;

// 섹터 DB 파일의 종목 · 섹터로 둥지를 만들어요. 시가총액은 줄 순서로 흉내 낸 값이에요(시험 안에서만).
function nestOf(id, { openedAt = "2026-12-07T09:00:59Z", hours = 24, stockCount = 30 } = {}) {
  const from = (id * 37) % (STOCKS.length - stockCount);
  const stocks = STOCKS.slice(from, from + stockCount).map((s, i) => ({
    id: s.id,
    name: s.name,
    marketCap: (stockCount - i) * 1e9,
  }));
  const sectors = SECTORS.slice(id % 59, (id % 59) + 1 + (id % 3));
  const opened = Date.parse(openedAt);
  return { id, openedAt, endsAt: new Date(opened + hours * HOUR).toISOString(), stocks, sectors };
}

const rowsOf = (plan) => [...plan.votes, ...plan.chats, ...plan.feeds, ...plan.likes, ...plan.scraps];

test("같은 둥지는 늘 같은 계획이고, 둥지가 다르면 계획도 달라요", () => {
  const a = planNest(nestOf(133), USERS, NEST_BOOK);
  assert.deepEqual(planNest(nestOf(133), USERS, NEST_BOOK), a);
  assert.ok(a.votes.length > 0 && a.chats.length > 0 && a.likes.length > 0);
  const b = planNest(nestOf(134), USERS, NEST_BOOK);
  assert.notDeepEqual(b.votes, a.votes);
});

test("시각은 모두 둥지가 열린 때와 닫힌 때 사이이고, 모이는 글이 올라온 뒤예요", () => {
  for (const [id, hours] of [[133, 24], [2, 5.29], [57, 24], [3, 4.15], [200, 1]]) {
    const nest = nestOf(id, { hours });
    const start = Date.parse(nest.openedAt);
    const end = Date.parse(nest.endsAt);
    const plan = planNest(nest, USERS, NEST_BOOK);
    for (const row of rowsOf(plan)) {
      const t = Date.parse(row.at);
      assert.ok(t >= start && t < end, `둥지 ${id}: ${row.at}`);
    }
    for (const f of plan.feeds) assert.ok(f.at > plan.chats[f.chat].at, `둥지 ${id} 모이 ${f.at}`);
    const sorted = plan.chats.map((c) => c.at);
    assert.deepEqual(sorted, sorted.slice().sort(), "채팅은 시각 순서로 넣어요");
  }
});

test("한 사람이 종목마다 1표 · 둥지마다 하트 1번 · 스크랩 1번, 모이는 남의 글에 한 번씩", () => {
  for (const id of [133, 7, 91, 250]) {
    const plan = planNest(nestOf(id), USERS, NEST_BOOK);
    const key = (...xs) => xs.join("|");
    assert.equal(new Set(plan.votes.map((v) => key(v.stock_id, v.user_id))).size, plan.votes.length);
    assert.equal(new Set(plan.likes.map((l) => l.user_id)).size, plan.likes.length);
    assert.equal(new Set(plan.scraps.map((s) => s.user_id)).size, plan.scraps.length);
    assert.equal(new Set(plan.feeds.map((f) => key(f.chat, f.user_id))).size, plan.feeds.length);
    for (const f of plan.feeds) assert.notEqual(f.user_id, plan.chats[f.chat].user_id);
    for (const row of rowsOf(plan)) assert.ok(USERS.includes(row.user_id));
    for (const row of [...plan.votes, ...plan.chats, ...plan.likes, ...plan.scraps])
      assert.equal(row.nest_id, id);
  }
});

test("양은 기획서 5절의 위 끝을 넘지 않아요", () => {
  for (let id = 1; id <= 60; id++) {
    const plan = planNest(nestOf(id, { stockCount: 20 + (id % 5) * 20 }), USERS, NEST_BOOK);
    const perStock = new Map();
    for (const v of plan.votes) perStock.set(v.stock_id, (perStock.get(v.stock_id) ?? 0) + 1);
    for (const n of perStock.values()) assert.ok(n <= BACKFILL.voteMax);
    const perChat = new Map();
    for (const f of plan.feeds) perChat.set(f.chat, (perChat.get(f.chat) ?? 0) + 1);
    for (const n of perChat.values()) assert.ok(n <= BACKFILL.feedMax);
    assert.ok(plan.likes.length <= BACKFILL.heartMax);
    assert.ok(plan.scraps.length <= BACKFILL.scrapMax);
    assert.ok(plan.chats.length <= BACKFILL.batch);
    assert.ok(planPeople(plan) <= plan.audience);
  }
});

test("시가총액 위쪽 종목일수록 표가 많고, 오른다 · 내린다가 섞여요", () => {
  let top = 0;
  let bottom = 0;
  let mixed = 0;
  for (let id = 1; id <= 40; id++) {
    const nest = nestOf(id);
    const order = byMarketCap(nest.stocks).map((s) => s.id);
    const plan = planNest(nest, USERS, NEST_BOOK);
    for (const v of plan.votes) {
      const rank = order.indexOf(v.stock_id);
      if (rank < 3) top++;
      if (rank >= order.length - 3) bottom++;
    }
    const dirs = new Map();
    for (const v of plan.votes) dirs.set(v.stock_id, (dirs.get(v.stock_id) ?? new Set()).add(v.direction));
    if ([...dirs.values()].some((d) => d.size === 2)) mixed++;
  }
  assert.ok(top > bottom * 3, `위 3종목 ${top}표 · 아래 3종목 ${bottom}표`);
  assert.ok(mixed >= 35);
});

test("가상 투표는 신호 건수를 읽지 않아요(건수를 바꿔도 계획이 같아요)", () => {
  const nest = nestOf(133);
  const withSignals = {
    ...nest,
    stocks: nest.stocks.map((s, i) => ({ ...s, cases: 9, up_count: i % 9, down_count: 9 - (i % 9), none_count: 0 })),
  };
  const flipped = {
    ...nest,
    stocks: nest.stocks.map((s, i) => ({ ...s, cases: 9, up_count: 9 - (i % 9), down_count: i % 9, none_count: 0 })),
  };
  assert.deepEqual(planNest(withSignals, USERS, NEST_BOOK), planNest(flipped, USERS, NEST_BOOK));
});

test("최근 둥지일수록 많고, 짧게 열렸던 둥지는 적거나 비어요", () => {
  const avg = (openedAt, k) => {
    let total = 0;
    for (let id = 1; id <= 40; id++) total += planNest(nestOf(id, { openedAt }), USERS, NEST_BOOK)[k].length;
    return total / 40;
  };
  for (const k of ["votes", "chats", "likes"])
    assert.ok(avg("2026-12-07T09:00:00Z", k) > avg("2026-02-10T09:00:00Z", k), k);

  const quick = planNest(nestOf(9, { hours: 49 / 3600 }), USERS, NEST_BOOK);
  assert.equal(rowsOf(quick).length, 0, "열자마자 닫은 둥지는 비워 둬요");
  let short = 0;
  let full = 0;
  for (let id = 1; id <= 20; id++) {
    short += rowsOf(planNest(nestOf(id, { hours: 5 }), USERS, NEST_BOOK)).length;
    full += rowsOf(planNest(nestOf(id), USERS, NEST_BOOK)).length;
  }
  assert.ok(short < full * 0.6, `5시간 ${short}줄 · 24시간 ${full}줄`);
});

test("채팅 글은 묶음의 보통 글에 둥지의 섹터 · 종목 이름을 넣은 것이고, 둥지 지킴이를 그대로 통과해요", () => {
  const flagged = new Set(FLAGGED_LINES.map((l) => l.text));
  const burst = new Set(BURST_REPEAT_LINES);
  let named = 0;
  let total = 0;
  for (let id = 1; id <= 30; id++) {
    const nest = nestOf(id);
    const talk = byMarketCap(nest.stocks).slice(0, BACKFILL.talkStocks);
    const allowed = new Set([
      ...NEST_LINES,
      ...nest.sectors.flatMap((s) => NEST_SECTOR_LINES.map((t) => fillCrowdLine(t, { sector: s }))),
      ...talk.flatMap((s) => NEST_STOCK_LINES.map((t) => fillCrowdLine(t, { stock: s.name }))),
    ]);
    for (const chat of planNest(nest, USERS, NEST_BOOK).chats) {
      assert.ok(allowed.has(chat.body), chat.body);
      assert.ok(isShown(chat.body), chat.body);
      assert.ok(!flagged.has(chat.body) && !burst.has(chat.body));
      total++;
      if (!NEST_LINES.includes(chat.body)) named++;
    }
  }
  // 기획서 4절: 이름이 든 글은 약 30~45%
  assert.ok(named / total > 0.3 && named / total < 0.6, `${named}/${total}`);
});

test("byMarketCap: 시가총액이 큰 순서, 없으면 뒤, 같으면 id 순서", () => {
  const order = byMarketCap([
    { id: "K2", name: "가", marketCap: null },
    { id: "K3", name: "나", marketCap: 5 },
    { id: "K1", name: "다", marketCap: 5 },
    { id: "U1", name: "라", marketCap: 9 },
  ]).map((s) => s.id);
  assert.deepEqual(order, ["U1", "K1", "K3", "K2"]);
});

test("종목방: 종목마다 20~40줄, 방 안에서 같은 글 없음, 지난 48시간 안, 둥지 지킴이 통과(섹터 DB 파일의 모든 종목)", () => {
  const now = Date.parse("2026-12-09T13:30:00Z");
  for (const s of STOCKS) {
    const lines = planRoom({ id: s.id, name: s.name, sector: s.sector }, USERS, ROOM_BOOK, now);
    const candidates = new Set(
      [...ROOM_LINES, ...ROOM_STOCK_LINES]
        .map((t) => fillCrowdLine(t, { stock: s.name, sector: s.sector }))
        .filter((t) => t !== null && isShown(t)),
    );
    const [lo, hi] = BACKFILL.roomLines;
    assert.ok(lines.length <= hi, s.id);
    assert.ok(lines.length >= Math.min(lo, candidates.size), s.id);
    assert.equal(new Set(lines.map((l) => l.body)).size, lines.length, s.id);
    for (const l of lines) {
      assert.ok(candidates.has(l.body), `${s.id} ${l.body}`);
      const t = Date.parse(l.at);
      assert.ok(t <= now - 5_000 && t >= now - BACKFILL.roomHours * HOUR, `${s.id} ${l.at}`);
      assert.ok(USERS.includes(l.user_id));
      assert.equal(l.stock_id, s.id);
    }
  }
  const first = STOCKS[0];
  const room = { id: first.id, name: first.name, sector: first.sector };
  assert.deepEqual(planRoom(room, USERS, ROOM_BOOK, now), planRoom(room, USERS, ROOM_BOOK, now));
});

// ── 표 채우기(12/10) ─────────────────────────────────────────

// 종목 절반은 0표, 몇 개는 1~2표, 나머지는 넉넉한 둥지
function existingOf(nest) {
  return new Map(nest.stocks.map((s, i) => [s.id, i % 2 === 0 ? 0 : i % 5 === 1 ? 1 + (i % 2) : 10 + i]));
}

test("표 채우기: 보이는 표가 적은 종목에만, 시각은 열려 있던 동안, 한 사람이 종목마다 1표", () => {
  for (const [id, hours] of [[133, 24], [9, 49 / 3600], [10, 27 / 3600], [2, 5.29], [57, 24]]) {
    const nest = nestOf(id, { hours });
    const existing = existingOf(nest);
    const rows = planVoteTopUp(nest, USERS, existing);
    const start = Date.parse(nest.openedAt);
    const end = Date.parse(nest.endsAt);
    const low = nest.stocks.filter((s) => existing.get(s.id) < BACKFILL.topUpBelow).map((s) => s.id);
    assert.deepEqual([...new Set(rows.map((r) => r.stock_id))].sort(), low.slice().sort(), `둥지 ${id}`);
    const key = (r) => `${r.stock_id}|${r.user_id}`;
    assert.equal(new Set(rows.map(key)).size, rows.length, `둥지 ${id}: 한 사람 1표`);
    for (const r of rows) {
      const t = Date.parse(r.at);
      assert.ok(t >= start && t < end, `둥지 ${id}: ${r.at}`);
      assert.equal(r.nest_id, id);
      assert.ok(USERS.includes(r.user_id));
      assert.ok(r.direction === "up" || r.direction === "down");
    }
  }
});

test("표 채우기: 종목마다 맞추는 표 수는 가안 범위 안이고, 시가총액 위쪽이 더 많아요", () => {
  const [lo, hi] = BACKFILL.topUpVotes;
  let top = 0;
  let bottom = 0;
  for (let id = 1; id <= 40; id++) {
    const nest = nestOf(id, { stockCount: 40 });
    const existing = existingOf(nest);
    const per = new Map();
    for (const r of planVoteTopUp(nest, USERS, existing)) per.set(r.stock_id, (per.get(r.stock_id) ?? 0) + 1);
    for (const [stock, n] of per) {
      const total = n + existing.get(stock);
      assert.ok(total >= lo && total <= hi && total <= BACKFILL.voteMax, `${stock} ${total}`);
    }
    const order = byMarketCap(nest.stocks).filter((s) => existing.get(s.id) === 0);
    top += order.slice(0, 3).reduce((acc, s) => acc + (per.get(s.id) ?? 0), 0);
    bottom += order.slice(-3).reduce((acc, s) => acc + (per.get(s.id) ?? 0), 0);
  }
  assert.ok(top > bottom * 1.5, `위 3종목 ${top}표 · 아래 3종목 ${bottom}표`);
});

test("표 채우기: 늘 같은 계획이고, 처음 계획과 씨앗이 달라요. 표가 넉넉하거나 종목이 없으면 비어요", () => {
  const nest = nestOf(133);
  const existing = new Map();
  const a = planVoteTopUp(nest, USERS, existing);
  assert.ok(a.length > 0);
  assert.deepEqual(planVoteTopUp(nest, USERS, existing), a);
  assert.notDeepEqual(planVoteTopUp(nestOf(134), USERS, existing), a);
  const first = planNest(nest, USERS, NEST_BOOK).votes;
  assert.notDeepEqual(
    a.filter((r) => r.stock_id === nest.stocks[0].id).map((r) => r.user_id),
    first.filter((r) => r.stock_id === nest.stocks[0].id).map((r) => r.user_id),
  );
  const plenty = new Map(nest.stocks.map((s) => [s.id, BACKFILL.topUpBelow]));
  assert.equal(planVoteTopUp(nest, USERS, plenty).length, 0);
  assert.equal(planVoteTopUp({ ...nest, stocks: [] }, USERS, existing).length, 0);
  assert.equal(planVoteTopUp(nest, [], existing).length, 0);
});

test("표 채우기: 신호 건수를 읽지 않아요(건수를 바꿔도 계획이 같아요)", () => {
  const nest = nestOf(57);
  const withSignals = (flip) => ({
    ...nest,
    stocks: nest.stocks.map((s, i) => ({
      ...s,
      cases: 9,
      up_count: flip ? 9 - (i % 9) : i % 9,
      down_count: flip ? i % 9 : 9 - (i % 9),
      none_count: 0,
    })),
  });
  const existing = existingOf(nest);
  assert.deepEqual(planVoteTopUp(withSignals(false), USERS, existing), planVoteTopUp(withSignals(true), USERS, existing));
  assert.deepEqual(planVoteTopUp(withSignals(false), USERS, existing), planVoteTopUp(nest, USERS, existing));
});

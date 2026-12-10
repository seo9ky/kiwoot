// 04 '실시간 인기 채팅방' · 종목 채팅방의 DB 읽기 시험. 돌리기: npm test (nest 폴더에서)
// 줄은 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { byPeople, roomTime, toRoomInfo, toRoomLines } from "./host-rooms.ts";

test("roomTime은 서울 시각 '시:분'", () => {
  assert.equal(roomTime("2026-12-10T04:05:00Z"), "13:05");
  assert.equal(roomTime("2026-12-10T15:30:00Z"), "00:30");
  assert.equal(roomTime(null), "");
  assert.equal(roomTime("아님"), "");
});

test("toRoomInfo는 모양이 맞는 줄만", () => {
  const info = toRoomInfo([
    { stock_id: "K0001", people: "12", last_nickname: "가", last_body: "글", last_at: "2026-12-10T04:05:00Z" },
    { stock_id: "K0002", people: 0, last_nickname: null, last_body: null, last_at: null },
    { stock_id: 3, people: 1 },
    { stock_id: "K0003", people: "아님" },
  ]);
  assert.deepEqual([...info.keys()], ["K0001", "K0002"]);
  assert.equal(info.get("K0001").people, 12);
  assert.equal(info.get("K0002").nick, null);
  assert.equal(toRoomInfo(null).size, 0);
});

test("toRoomLines는 옛 글부터", () => {
  const lines = toRoomLines([
    { id: 2, nickname: "나중", body: "둘", created_at: "2026-12-10T04:06:00Z" },
    { id: 1, nickname: "먼저", body: "하나", created_at: "2026-12-10T04:05:00Z" },
    { id: 3, nickname: null, body: "버림" },
  ]);
  assert.deepEqual(lines.map((l) => l.id), [1, 2]);
  assert.equal(lines[0].time, "13:05");
  assert.equal(toRoomLines("아님"), null);
});

test("byPeople은 사람이 많은 방부터, 같으면 원래 순서, 못 읽으면 그대로", () => {
  const rooms = [{ stockId: "A" }, { stockId: "B" }, { stockId: "C" }, { stockId: "D" }];
  const info = new Map([
    ["A", { people: 5 }],
    ["B", { people: 9 }],
    ["C", { people: 5 }],
  ]);
  assert.deepEqual(byPeople(rooms, info).map((r) => r.stockId), ["B", "A", "C", "D"]);
  assert.deepEqual(byPeople(rooms, null).map((r) => r.stockId), ["A", "B", "C", "D"]);
});

test("04 방의 stockId · code · 이름은 섹터 DB 파일의 같은 줄", async () => {
  const { readFileSync } = await import("node:fs");
  const { HOST_ROOMS, DEMO_CHAT_ROOMS, DEMO_CHAT_ROOMS_MORE, DEMO_CHAT_ROOMS_US, DEMO_CHAT_ROOMS_US_MORE } =
    await import("./demo-community.ts");
  const rows = readFileSync(new URL("../../report/data/reference/stocks.csv", import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((r) => r.split(","));
  const rooms = [...DEMO_CHAT_ROOMS, ...DEMO_CHAT_ROOMS_MORE, ...DEMO_CHAT_ROOMS_US, ...DEMO_CHAT_ROOMS_US_MORE];
  assert.equal(HOST_ROOMS.length, rooms.length);
  assert.equal(new Set(HOST_ROOMS.map((r) => r.stockId)).size, rooms.length);
  for (const r of rooms) {
    const row = rows.find((x) => x[0] === r.stockId);
    assert.ok(row, r.stockId);
    assert.equal(row[2], r.name);
    assert.equal(row[3], r.code);
  }
});

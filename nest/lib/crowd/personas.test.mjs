// 가상 이용자 페르소나 시험(12/10, 가안). 돌리기: npm test (nest 폴더에서).
// 섹터 이름이 섹터 DB 파일에 있는지, 직업 묶음 · 시각 무게 · 나이대 말투가 정한 대로인지,
// 엔진에 페르소나를 넘기면 무리 · 들어와 있음이 그쪽으로 기우는지, 없으면 예전과 같은지 봐요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACTIVE_HOURS,
  AGE_WEIGHTS,
  HOUR_WEIGHT,
  POLITICAL_WORDS,
  REGISTER_BY_AGE,
  SECTOR_WORDS,
  ageBandOf,
  engineProfileOf,
  hourWeight,
  jobGroupOf,
  profileFrom,
  sectorsOf,
} from "./personas.ts";
import { CROWD_PERSONAS } from "./personas-data.ts";
import { presenceOf, rosterOf } from "./engine.ts";

const SECTOR_NAMES = new Set(
  readFileSync(new URL("../../../report/data/reference/sectors.csv", import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .split("\n")
    .slice(1)
    .filter(Boolean)
    .map((l) => l.split(",")[2]),
);

test("섹터 낱말표의 섹터 이름은 모두 섹터 DB 파일에 있어요", () => {
  for (const [name] of SECTOR_WORDS) assert.ok(SECTOR_NAMES.has(name), name);
});

test("뽑아 둔 페르소나의 섹터도 섹터 DB 파일에만 있고, 이름 · 글 칸이 없어요", () => {
  for (const p of CROWD_PERSONAS) {
    for (const s of p.sectors) assert.ok(SECTOR_NAMES.has(s), s);
    assert.deepEqual(Object.keys(p).sort(), ["age", "job", "province", "sector".concat("s"), "sex"].sort());
  }
});

test("나이대 비중은 합이 1이고, 말투 몫도 나이대마다 합이 1이에요", () => {
  const sum = Object.values(AGE_WEIGHTS).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
  for (const r of Object.values(REGISTER_BY_AGE)) assert.ok(Math.abs(r.polite + r.banmal + r.self - 1) < 1e-9);
});

test("나이대 · 직업 묶음 · 섹터", () => {
  assert.equal(ageBandOf(18), null);
  assert.equal(ageBandOf(29), "20대");
  assert.equal(ageBandOf(74), "60대 이상");
  assert.equal(jobGroupOf("하역 및 적재 관련 단순 종사원", 74), "field");
  assert.equal(jobGroupOf("회계 사무원", 71), "office");
  assert.equal(jobGroupOf("무직", 40), "home");
  assert.equal(jobGroupOf("무직", 70), "retired");
  assert.deepEqual(sectorsOf(["하역 및 적재 관련 단순 종사원", "해당없음", "['무등산 둘레길 산책', '전통시장 맛집 탐방']"]), ["운송", "외식", "레저"]); // 무등산의 '등산'도 레저로 읽어요
  assert.deepEqual(sectorsOf(["", ""]), []);
});

test("정치 낱말 목록은 비어 있지 않아요", () => {
  assert.ok(POLITICAL_WORDS.length > 0 && POLITICAL_WORDS.includes("정치"));
});

test("자주 들어오는 시각에는 무게가 크고, 아닐 때 작아요", () => {
  const office = { age: "30대", sex: "여자", province: "서울", job: "office", sectors: [] };
  assert.equal(hourWeight(office, 8), HOUR_WEIGHT.active);
  assert.equal(hourWeight(office, 15), HOUR_WEIGHT.idle);
  assert.equal(hourWeight(null, 15), 1);
  for (const windows of Object.values(ACTIVE_HOURS)) for (const [a, b] of windows) assert.ok(a >= 0 && b <= 24 && a < b);
});

test("이용자 id로 고른 페르소나는 늘 같고, 목록이 비면 없어요", () => {
  const list = [
    { age: "20대", sex: "남자", province: "서울", job: "student", sectors: ["게임"] },
    { age: "50대", sex: "여자", province: "부산", job: "owner", sectors: ["외식"] },
  ];
  assert.deepEqual(profileFrom(list, "user-a"), profileFrom(list, "user-a"));
  assert.equal(profileFrom([], "user-a"), null);
  assert.equal(engineProfileOf([], "user-a"), null);
  assert.equal(engineProfileOf(list, "user-a").register, REGISTER_BY_AGE[profileFrom(list, "user-a").age]);
});

const USERS = Array.from({ length: 300 }, (_, i) => `u${String(i).padStart(3, "0")}`);

test("페르소나가 없으면 무리 · 들어와 있음은 예전과 같아요", () => {
  assert.deepEqual(rosterOf(11, USERS, ["반도체"], undefined), rosterOf(11, USERS));
  const r = rosterOf(11, USERS);
  assert.deepEqual(presenceOf(11, r, 29_000_000, undefined), presenceOf(11, r, 29_000_000));
});

test("둥지 섹터에 관심 있는 사람이 무리에 더 많이 들어와요", () => {
  const fans = new Set(USERS.filter((_, i) => i % 5 === 0)); // 60명(20%)
  const profileOf = (u) => ({ sectors: fans.has(u) ? ["반도체"] : ["외식"], weightAt: () => 1, register: REGISTER_BY_AGE["30대"] });
  let inRoster = 0;
  let total = 0;
  for (let id = 1; id <= 40; id++) {
    const roster = rosterOf(id, USERS, ["반도체"], profileOf);
    assert.equal(roster.length, rosterOf(id, USERS).length); // 무리 크기는 같아요
    inRoster += roster.filter((u) => fans.has(u)).length;
    total += roster.length;
  }
  // 관심 있는 사람은 전체의 20%. 12/12부터 무리가 120~260명(300명 가운데)이라 몫의 위 끝이 낮아져 0.3 → 0.25
  assert.ok(inRoster / total > 0.25, `관심 있는 사람 몫 ${inRoster / total}`);
});

test("자주 들어오는 시각이면 들어와 있는 사람이 늘어요", () => {
  const roster = rosterOf(12, USERS);
  const busy = () => ({ sectors: [], weightAt: () => HOUR_WEIGHT.active, register: REGISTER_BY_AGE["30대"] });
  const idle = () => ({ sectors: [], weightAt: () => HOUR_WEIGHT.idle, register: REGISTER_BY_AGE["30대"] });
  const minute = 29_000_000 + 600; // 서울 낮
  assert.ok(presenceOf(12, roster, minute, busy).length > presenceOf(12, roster, minute, idle).length);
});

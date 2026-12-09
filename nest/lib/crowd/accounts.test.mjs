// 가상 이용자 계정(닉네임 · 얼굴 · 주소) 시험. 돌리기: npm test (nest 폴더에서).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CROWD_COUNT,
  CROWD_EMAIL_PATTERN,
  crowdAvatar,
  crowdEmail,
  crowdNicknameCandidates,
} from "./accounts.ts";
import { checkNickname } from "../keeper/rules.ts";

const names = crowdNicknameCandidates();

test("닉네임 후보는 겹치지 않고, 300명에 여분까지 넉넉해요", () => {
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.length >= CROWD_COUNT + 60, `후보 ${names.length}개`);
});

test("씨앗이 같아 늘 같은 순서예요", () => {
  assert.deepEqual(crowdNicknameCandidates(), names);
});

test("모두 둥지 지킴이 닉네임 규칙을 그대로 통과해요", () => {
  for (const name of names) {
    const r = checkNickname(name);
    assert.ok(r.ok, `${name} → ${r.ok ? "" : r.code}`);
    assert.equal(r.nickname, name);
  }
});

test("실제 이용자가 이미 쓰는 닉네임(DB 변경 27번)은 없어요", () => {
  const sql = readFileSync(
    new URL(
      "../../../supabase/migrations/20261207210000_community_nicknames.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const used = [...sql.matchAll(/'([^'\n]+)'/g)].map((m) => m[1]);
  assert.ok(used.includes("소심한개미"), "27번 파일에서 이름을 읽어요");
  for (const name of used) assert.ok(!names.includes(name), name);
});

test("화면 문구 검사의 쓰지 않는 말이 들지 않아요", () => {
  // 낱말 목록은 scripts/check_wording.py에서 그대로 읽어요(목록을 두 곳에 두지 않게).
  const py = readFileSync(
    new URL("../../../scripts/check_wording.py", import.meta.url),
    "utf8",
  );
  const patterns = [...py.matchAll(/^\s+\("[^"]+", r"([^"]+)",/gm)].map(
    (m) => new RegExp(m[1]),
  );
  assert.ok(patterns.length >= 10, `낱말 ${patterns.length}개`);
  for (const name of names)
    for (const re of patterns) assert.ok(!re.test(name), `${name} ← ${re}`);
});

test("종목 이름(섹터 DB 파일)이 닉네임 안에 들지 않아요", () => {
  const csv = readFileSync(
    new URL("../../../report/data/reference/stocks.csv", import.meta.url),
    "utf8",
  ).replace(/^﻿/, "");
  const [head, ...rows] = csv.trim().split("\n");
  const col = head.split(",").indexOf("name");
  assert.ok(col >= 0);
  const stocks = rows
    .map((r) => r.split(",")[col].replace(/\(.*\)/, "").trim().toLowerCase())
    .filter((s) => [...s].length >= 2);
  assert.ok(stocks.length > 1000, `종목 ${stocks.length}개`);
  for (const name of names) {
    const low = name.toLowerCase();
    for (const s of stocks) assert.ok(!low.includes(s), `${name} ⊃ ${s}`);
  }
});

test("얼굴은 21장을 차례로 돌려 써서 한 장에 14~15명이에요", () => {
  const count = new Map();
  for (let n = 1; n <= CROWD_COUNT; n++) {
    const face = crowdAvatar(n);
    assert.match(face, /^face-(0[1-9]|1[0-9]|2[01])$/);
    count.set(face, (count.get(face) ?? 0) + 1);
  }
  assert.equal(count.size, 21);
  for (const c of count.values()) assert.ok(c === 14 || c === 15, String(c));
});

test("계정 주소는 번호마다 하나이고 메일이 가지 않는 example.com이에요", () => {
  const emails = Array.from({ length: CROWD_COUNT }, (_, i) => crowdEmail(i + 1));
  assert.equal(new Set(emails).size, CROWD_COUNT);
  for (const e of emails) assert.match(e, CROWD_EMAIL_PATTERN);
  assert.equal(crowdEmail(7), "kiwoot-crowd-007@example.com");
});

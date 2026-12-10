// 가상 이용자 문장 묶음 시험. 돌리기: npm test (nest 폴더에서).
// 모든 보통 글에 섹터 62개 · 종목 1,505개 이름을 넣어 둥지 지킴이 규칙에 돌려요(기획서 9절).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BURST_REPEAT_LINES,
  CROWD_FLAIRS,
  CROWD_TYPO_KEYS,
  EDIT_ADDONS,
  NEST_CASUAL_LINES,
  NEST_CHAT_FELT,
  NEST_CHAT_TAILS,
  FLAGGED_KIND_CATEGORY,
  FLAGGED_LINES,
  NEST_LINES,
  NEST_SECTOR_LINES,
  NEST_STOCK_LINES,
  ROOM_LINES,
  ROOM_STOCK_LINES,
  crowdStockName,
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

const PLAIN = [...NEST_LINES, ...ROOM_LINES, ...BURST_REPEAT_LINES];
const WITH_SECTOR = NEST_SECTOR_LINES;
const WITH_STOCK = [...NEST_STOCK_LINES, ...ROOM_STOCK_LINES];
const NORMAL = [...PLAIN, ...WITH_SECTOR, ...WITH_STOCK];

test("묶음마다 겹치는 문장이 없고, 종목방 하나를 채울 만큼 넉넉해요", () => {
  for (const list of [NEST_LINES, NEST_SECTOR_LINES, NEST_STOCK_LINES, ROOM_LINES, ROOM_STOCK_LINES, BURST_REPEAT_LINES])
    assert.equal(new Set(list).size, list.length);
  assert.ok(NEST_LINES.length + NEST_SECTOR_LINES.length + NEST_STOCK_LINES.length >= 90);
  // 기획서 7절: 종목방 하나에 20~40줄 → 40줄까지 같은 문장을 되풀이하지 않아도 돼요
  assert.ok(ROOM_LINES.length + ROOM_STOCK_LINES.length >= 40);
  assert.ok(BURST_REPEAT_LINES.length >= 4);
});

test("자리는 {sector} · {stock}뿐이고, 자리 뒤에 받침 따라 바뀌는 조사가 붙지 않아요", () => {
  for (const t of PLAIN) assert.ok(!t.includes("{"), t);
  for (const t of WITH_SECTOR) {
    assert.ok(t.includes("{sector}") && !t.includes("{stock}"), t);
  }
  for (const t of NEST_STOCK_LINES) assert.ok(t.includes("{stock}") && !t.includes("{sector}"), t);
  for (const t of ROOM_STOCK_LINES) assert.ok(t.includes("{stock}"), t);
  for (const t of NORMAL) {
    assert.equal(t.replace(/\{(sector|stock)\}/g, "").includes("{"), false, t);
    for (const m of t.matchAll(/\{(?:sector|stock)\}(.?.?)/g))
      assert.match(m[1], /^(?:$|[\s?.!,]|도|만|의|에|까지|부터)/, `${t} ← '${m[1]}'`);
  }
});

test("보통 글은 어느 섹터 · 종목 이름을 넣어도 둥지 지킴이 규칙을 그대로 통과해요", () => {
  for (const t of PLAIN) assert.equal(applyRules(t).state, "shown", t);
  for (const t of WITH_SECTOR)
    for (const sector of SECTORS) {
      const text = fillCrowdLine(t, { sector });
      assert.equal(applyRules(text).state, "shown", text);
    }
  // 이름 자체가 규칙에 걸리는 종목만 빼요(엔진이 보내기 전에 규칙에 한 번 더 돌려 건너뛰어요).
  const selfFlagged = new Set();
  for (const t of WITH_STOCK)
    for (const s of STOCKS) {
      const text = fillCrowdLine(t, { stock: s.name, sector: s.sector });
      assert.ok(text, `${t} ← ${s.name}`);
      assert.ok([...text].length <= 80, text);
      if (applyRules(text).state === "shown") continue;
      assert.notEqual(applyRules(crowdStockName(s.name)).state, "shown", text);
      selfFlagged.add(s.name);
    }
  assert.ok(selfFlagged.size <= 5, `이름이 걸리는 종목 ${selfFlagged.size}개`);
});

test("보통 글에는 숫자 · 매매 · 실적 · 오르내림 말과 답하는 모양이 없어요(기획서 10절)", () => {
  const NOT_IN_NORMAL =
    /\d|매수|매도|사세요|파세요|사자|팔자|손절|익절|몰빵|떡상|떡락|가즈아|급등|급락|폭등|폭락|상한가|하한가|수익|리딩|오를|올라갈|올라간|오른다|내릴|내려갈|내려간|내린다|상승|하락|합병|인수|매각|증자|상장폐지|실적|매출|이익|적자|흑자|대박|쪽박|보유|물렸|존버/;
  for (const t of NORMAL) {
    assert.ok(!NOT_IN_NORMAL.test(t), `${t} ← ${t.match(NOT_IN_NORMAL)?.[0]}`);
    assert.ok(!/^(맞|그렇|감사|동의|저도|ㅇㅇ|넵|네\s|아니요)/.test(t), t);
    assert.ok(!t.includes("@"), t);
  }
});

test("화면 문구 검사의 쓰지 않는 말이 들지 않아요", () => {
  const py = readFileSync(new URL("../../../scripts/check_wording.py", import.meta.url), "utf8");
  const patterns = [...py.matchAll(/^\s+\("[^"]+", r"([^"]+)",/gm)].map((m) => new RegExp(m[1]));
  assert.ok(patterns.length >= 10);
  const texts = [
    ...PLAIN,
    ...WITH_SECTOR.flatMap((t) => SECTORS.map((sector) => fillCrowdLine(t, { sector }))),
    ...WITH_STOCK,
    ...FLAGGED_LINES.map((f) => f.text),
    ...NEST_CASUAL_LINES,
    ...CROWD_FLAIRS.flat(),
  ];
  for (const text of texts)
    for (const re of patterns) assert.ok(!re.test(text), `${text} ← ${re}`);
});

test("문장에 종목 이름을 직접 적지 않아요(이름은 자리로만 들어가요)", () => {
  const names = STOCKS.map((s) => crowdStockName(s.name).toLowerCase()).filter((n) => [...n].length >= 2);
  for (const text of [...NORMAL, ...NEST_CASUAL_LINES, ...FLAGGED_LINES.map((f) => f.text)]) {
    const low = text.replace(/\{(sector|stock)\}/g, " ").toLowerCase();
    for (const n of names) assert.ok(!low.includes(n), `${text} ⊃ ${n}`);
  }
});

test("걸리는 글은 모두 정한 구분으로 둥지 지킴이에 걸려요", () => {
  const kinds = new Map();
  for (const { kind, text } of FLAGGED_LINES) {
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    assert.ok(!text.includes("{"), text);
    const r = applyRules(text);
    assert.notEqual(r.state, "shown", text);
    assert.ok(r.hits.some((h) => h.category === FLAGGED_KIND_CATEGORY[kind]), `${kind}: ${text}`);
    if (r.state === "partly_masked") {
      assert.ok(r.shownBody.includes("●●●"), text);
      assert.ok(!/\d|@/.test(r.shownBody), r.shownBody);
    }
  }
  // 기획서 4절의 네 가지(리딩 · 외부 유도 · 투자 권유 · 연락처)와 발표에서 보일 매매 선동 · 허위정보 · 욕설
  for (const kind of Object.keys(FLAGGED_KIND_CATEGORY)) assert.ok((kinds.get(kind) ?? 0) >= 3, kind);
});

test("자리 채우기: 종목 이름 끝 표시는 빼고, 채울 이름이 없으면 건너뛰어요", () => {
  assert.equal(crowdStockName("가나다(ADR)"), "가나다");
  assert.equal(crowdStockName("가나 다라"), "가나 다라");
  assert.equal(fillCrowdLine("{stock} 방 들어와 봤어요", { stock: "가나다(ADR)" }), "가나다 방 들어와 봤어요");
  assert.equal(fillCrowdLine("{stock}도 {sector} 쪽", { stock: "가나다", sector: "라마" }), "가나다도 라마 쪽");
  assert.equal(fillCrowdLine("{stock}도 {sector} 쪽", { stock: "가나다" }), null);
  assert.equal(fillCrowdLine("{sector} 쪽", {}), null);
  assert.equal(fillCrowdLine("원문 먼저 읽고 왔어요"), "원문 먼저 읽고 왔어요");
});

// ── 12/10 오후: 사람마다 말투 · 일상 글 · 오타 자판 글자 ────────────────────────────

test("일상 글은 규칙을 통과하고, 숫자는 시각 · 횟수 · 날짜만 써요(값 · 비율 · 금액 없음)", () => {
  assert.equal(new Set(NEST_CASUAL_LINES).size, NEST_CASUAL_LINES.length);
  const NOT_IN_CASUAL =
    /매수|매도|사세요|파세요|손절|익절|급등|급락|수익|리딩|상승|하락|실적|매출|이익|보유|존버|%|\$|\d\s*(원|만|억|조|달러)/;
  for (const t of NEST_CASUAL_LINES) {
    assert.equal(applyRules(t).state, "shown", t);
    assert.ok(!NOT_IN_CASUAL.test(t), `${t} ← ${t.match(NOT_IN_CASUAL)?.[0]}`);
    for (const m of t.matchAll(/\d+/g)) {
      const after = t.slice(m.index + m[0].length);
      assert.ok(/^(시|분|번째|번|개째|일차|회)/.test(after), `${t}: 숫자 ${m[0]} 뒤 '${after.slice(0, 3)}'`);
      assert.ok(m[0].length <= 2, t);
    }
    assert.ok(!t.includes("@") && !t.includes("{"), t);
  }
  assert.ok(NEST_CASUAL_LINES.some((t) => /\d/.test(t)));
  assert.ok(NEST_CASUAL_LINES.some((t) => /[A-Za-z]/.test(t)));
  assert.ok(NEST_CASUAL_LINES.some((t) => /\p{Extended_Pictographic}/u.test(t)));
});

test("말투 버릇을 붙여도 규칙을 통과하고, 오타 자판 글자로 끝나지 않아요", () => {
  assert.ok(CROWD_FLAIRS.length >= 4 && CROWD_FLAIRS[0].length === 0);
  const ends = (t) => CROWD_TYPO_KEYS.some((k) => t.endsWith(k));
  for (const set of CROWD_FLAIRS)
    for (const f of set) {
      assert.ok(!ends(f), f);
      for (const t of [...NEST_LINES, ...NEST_CASUAL_LINES]) assert.equal(applyRules(`${t}${f}`).state, "shown", `${t}${f}`);
    }
  for (const t of [...NORMAL, ...NEST_CASUAL_LINES, ...NEST_CHAT_FELT, ...NEST_CHAT_TAILS, ...EDIT_ADDONS]) assert.ok(!ends(t), t);
  // 오타 글자를 붙여도 걸리지 않아요(보낸 뒤 엔진이 떼어 고쳐요).
  for (const k of CROWD_TYPO_KEYS) for (const t of [...NEST_LINES, ...NEST_CASUAL_LINES]) assert.equal(applyRules(`${t}${k}`).state, "shown", `${t}${k}`);
});

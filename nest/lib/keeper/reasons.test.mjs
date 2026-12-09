// 둥지 지킴이 '이유 보기'와 '판정 현황' 시험. 돌리기: npm test (nest 폴더에서)
// 시험 문장은 규칙이 도는지 보려고 지어낸 짧은 글이에요(둥지 지킴이 학습·평가 문장이 아니에요).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  categoriesFromHits,
  OPERATOR_TEXT,
  reviewedByOperator,
  RULE_CATEGORY,
  sanctionReasonTexts,
  summarizeJudgements,
} from "./reasons.ts";
import { applyRules, CATEGORY_TEXT } from "./rules.ts";

test("rules.ts의 규칙 이름이 모두 구분 표에 있어요", () => {
  const source = readFileSync(new URL("./rules.ts", import.meta.url), "utf8");
  const names = [...source.matchAll(/rule: "([a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(names.length > 10);
  for (const name of names)
    assert.ok(RULE_CATEGORY[name], `구분 표에 없는 규칙: ${name}`);
});

test("규칙이 붙인 구분과 표의 구분이 같아요", () => {
  for (const text of [
    "텔레그램 t.me/abcd 로 오세요",
    "010-0000-0000 으로 연락 주세요",
  ]) {
    for (const hit of applyRules(text).hits) {
      assert.equal(RULE_CATEGORY[hit.rule], hit.category);
    }
  }
});

test("모델 구분과 규칙을 함께 풀고, 같은 구분은 한 번만", () => {
  const out = categoriesFromHits([
    "outside_room",
    "model:solicit",
    "model:rumor",
    "model:없는것",
    "모르는규칙",
  ]);
  assert.deepEqual(out, [
    { category: "solicit", source: "rule" },
    { category: "rumor", source: "model" },
  ]);
});

test("판정 현황을 세요", () => {
  const s = summarizeJudgements([
    { state: "shown", rule_hits: [], judge_ms: 40 },
    { state: "hidden", rule_hits: ["model:rumor"], judge_ms: 500 },
    { state: "partly_masked", rule_hits: ["profanity"], judge_ms: null },
    {
      state: "blocked",
      rule_hits: ["messenger_link", "outside_room"],
      judge_ms: 60,
    },
  ]);
  assert.equal(s.total, 4);
  assert.deepEqual(s.states, {
    shown: 1,
    partly_masked: 1,
    hidden: 1,
    blocked: 1,
  });
  assert.equal(s.judged, 3);
  assert.equal(s.late, 1);
  assert.equal(s.p50, 60);
  assert.deepEqual(
    s.categories.map((c) => [c.category, c.rule, c.model]).sort(),
    [
      ["abuse", 1, 0],
      ["rumor", 0, 1],
      ["solicit", 1, 0],
    ],
  );
});

test("운영자가 신고를 보고 가린 글은 '운영자 확인'이에요(모델 판정이 아니에요)", () => {
  assert.equal(OPERATOR_TEXT, "운영자 확인");
  assert.equal(reviewedByOperator(["operator:report"]), true);
  assert.equal(reviewedByOperator(["profanity", "operator:다른것"]), true);
  assert.equal(reviewedByOperator(["model:abuse", "profanity"]), false);
  assert.equal(reviewedByOperator([]), false);
  // 구분 풀기는 운영자 표시를 모델 구분으로 읽지 않아요
  assert.deepEqual(categoriesFromHits(["operator:report"]), []);
  const s = summarizeJudgements([
    { state: "hidden", rule_hits: ["operator:report"], judge_ms: 30 },
    { state: "hidden", rule_hits: ["model:rumor"], judge_ms: 30 },
  ]);
  assert.equal(s.operator, 1);
});

test("남의 조치 줄의 구분 이름('이유 보기'와 같아요)", () => {
  assert.deepEqual(
    sanctionReasonTexts(["outside_room", "model:solicit", "profanity"], false, CATEGORY_TEXT),
    ["리딩·외부 유도", "욕설·혐오"],
  );
  assert.deepEqual(sanctionReasonTexts(["profanity"], true, CATEGORY_TEXT), ["신고 누적"]);
  assert.deepEqual(sanctionReasonTexts([], false, CATEGORY_TEXT), []);
  assert.deepEqual(sanctionReasonTexts(["operator:report"], false, CATEGORY_TEXT), []);
});

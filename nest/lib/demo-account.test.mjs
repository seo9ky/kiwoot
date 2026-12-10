import { test } from "node:test";
import assert from "node:assert/strict";
import { holdingRow, holdingsFor, wonText, pctText, DEMO_HOLDINGS, USD_KRW } from "./demo-account.ts";

test("국내 합계는 손으로 계산한 값과 같아요", () => {
  const kr = holdingsFor("kr");
  // 50 × 186,900 + 8 × 1,268,000 = 9,345,000 + 10,144,000
  assert.equal(kr.value, 19489000);
  // 50 × 8,500 + 8 × 116,000 = 425,000 + 928,000
  assert.equal(kr.pnl, 1353000);
  assert.deepEqual(kr.rows.map((r) => r.name), ["삼성전자", "SK하이닉스"]);
});

test("해외는 달러로 계산해 환율을 곱해요", () => {
  const us = holdingsFor("us");
  assert.equal(USD_KRW, 1450);
  // 엔비디아 30 × 131.24 × 1,450 = 5,708,940 / 30 × 12.74 × 1,450 = 554,190
  // 테슬라 10 × 421.06 × 1,450 = 6,105,370 / 10 × 22.86 × 1,450 = 331,470
  assert.equal(us.value, 5708940 + 6105370);
  assert.equal(us.pnl, 554190 + 331470);
  assert.deepEqual(us.rows.map((r) => r.name), ["엔비디아", "테슬라"]);
});

test("국내 현재가를 받으면 그 값으로 계산해요", () => {
  const r = holdingRow(DEMO_HOLDINGS[0], 170000);
  assert.equal(r.now, 170000);
  assert.equal(r.value, 8500000);
  assert.equal(r.pnl, -420000);
  assert.ok(r.pnlPct < 0);
  assert.equal(holdingRow(DEMO_HOLDINGS[0], 0).now, 186900);
});

test("글 모양", () => {
  assert.equal(wonText(19489000), "19,489,000원");
  assert.equal(wonText(1353000, true), "+1,353,000원");
  assert.equal(wonText(-420000, true), "-420,000원");
  assert.equal(wonText(0, true), "0원");
  assert.equal(pctText(4.7645), "+4.76%");
  assert.equal(pctText(-1.1), "-1.10%");
});

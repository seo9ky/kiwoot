import { test } from "node:test";
import assert from "node:assert/strict";
import { holdingRow, holdingsFor, wonText, pctText, usdText, usdOf, DEMO_HOLDINGS, USD_KRW } from "./demo-account.ts";

test("국내 합계는 손으로 계산한 값과 같아요", () => {
  const kr = holdingsFor("kr");
  // 50 × 186,900 + 8 × 1,268,000 + 30 × 90,800 = 9,345,000 + 10,144,000 + 2,724,000
  assert.equal(kr.value, 22213000);
  // 50 × 8,500 + 8 × 116,000 + 30 × 6,600 = 425,000 + 928,000 + 198,000
  assert.equal(kr.pnl, 1551000);
  assert.deepEqual(kr.rows.map((r) => r.name), ["삼성전자", "SK하이닉스", "LG씨엔에스"]);
});

test("해외는 달러로 계산해 환율을 곱해요", () => {
  const us = holdingsFor("us");
  assert.equal(USD_KRW, 1320);
  // 엔비디아 30 × 131.24 × 1,320 = 5,197,104 / 30 × 12.74 × 1,320 = 504,504
  // 테슬라 10 × 421.06 × 1,320 = 5,557,992 / 10 × 22.86 × 1,320 = 301,752
  // 팔란티어 테크 40 × 156.80 × 1,320 = 8,279,040 / 40 × 14.50 × 1,320 = 765,600
  assert.equal(us.value, 5197104 + 5557992 + 8279040);
  assert.equal(us.pnl, 504504 + 301752 + 765600);
  assert.deepEqual(us.rows.map((r) => r.name), ["엔비디아", "테슬라", "팔란티어 테크"]);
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

test("달러 보기", () => {
  assert.equal(usdText(3937.2), "$3,937.20");
  assert.equal(usdText(382.2, true), "+$382.20");
  assert.equal(usdText(-5, true), "-$5.00");
  assert.equal(usdText(0, true), "$0.00");
  const [nvda, tsla, pltr] = holdingsFor("us").rows;
  // 엔비디아 30 × 131.24 = 3,937.20 / 30 × 12.74 = 382.20, 테슬라 10 × 421.06 = 4,210.60 / 10 × 22.86 = 228.60
  assert.equal(usdText(usdOf(nvda).value), "$3,937.20");
  assert.equal(usdText(usdOf(nvda).pnl, true), "+$382.20");
  assert.equal(usdText(usdOf(tsla).value), "$4,210.60");
  assert.equal(usdText(usdOf(tsla).pnl, true), "+$228.60");
  // 팔란티어 테크 40 × 156.80 = 6,272.00 / 40 × 14.50 = 580.00
  assert.equal(usdText(usdOf(pltr).value), "$6,272.00");
  assert.equal(usdText(usdOf(pltr).pnl, true), "+$580.00");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { holdingRow, holdingsFor, wonText, pctText, usdText, usdOf, DEMO_HOLDINGS, USD_KRW } from "./demo-account.ts";

test("국내 합계는 손으로 계산한 값과 같아요", () => {
  const kr = holdingsFor("kr");
  // 47 × 186,900 + 7 × 1,268,000 + 23 × 90,800 = 8,784,300 + 8,876,000 + 2,088,400
  assert.equal(kr.value, 19748700);
  // 47 × 8,463 + 7 × 115,714 + 23 × 6,583 = 397,761 + 809,998 + 151,409
  assert.equal(kr.pnl, 1359168);
  assert.deepEqual(kr.rows.map((r) => r.name), ["삼성전자", "SK하이닉스", "LG씨엔에스"]);
});

test("해외는 달러로 계산해 환율을 곱해요", () => {
  const us = holdingsFor("us");
  assert.equal(USD_KRW, 1320);
  // 엔비디아 31 × 131.24 × 1,320 = 5,370,340.8 / 31 × 12.77 × 1,320 = 522,548.4
  // 테슬라 12 × 421.06 × 1,320 = 6,669,590.4 / 12 × 22.83 × 1,320 = 361,627.2
  // 팔란티어 테크 37 × 156.83 × 1,320 = 7,659,577.2 / 37 × 14.45 × 1,320 = 705,738
  // 종목마다 원 단위로 반올림한 뒤 더해요.
  assert.equal(us.value, 5370341 + 6669590 + 7659577);
  assert.equal(us.pnl, 522548 + 361627 + 705738);
  assert.deepEqual(us.rows.map((r) => r.name), ["엔비디아", "테슬라", "팔란티어 테크"]);
});

test("국내 현재가를 받으면 그 값으로 계산해요", () => {
  const r = holdingRow(DEMO_HOLDINGS[0], 170000);
  assert.equal(r.now, 170000);
  assert.equal(r.value, 7990000);
  assert.equal(r.pnl, -396539);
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
  // 엔비디아 31 × 131.24 = 4,068.44 / 31 × 12.77 = 395.87, 테슬라 12 × 421.06 = 5,052.72 / 12 × 22.83 = 273.96
  assert.equal(usdText(usdOf(nvda).value), "$4,068.44");
  assert.equal(usdText(usdOf(nvda).pnl, true), "+$395.87");
  assert.equal(usdText(usdOf(tsla).value), "$5,052.72");
  assert.equal(usdText(usdOf(tsla).pnl, true), "+$273.96");
  // 팔란티어 테크 37 × 156.83 = 5,802.71 / 37 × 14.45 = 534.65
  assert.equal(usdText(usdOf(pltr).value), "$5,802.71");
  assert.equal(usdText(usdOf(pltr).pnl, true), "+$534.65");
});

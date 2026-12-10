// 03 · 04 현재가 · 등락률 옮기기 시험. 값은 지어낸 숫자예요.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cellNumber, flashDir, newerQuotes, priceText, rateText, toQuotes, withQuote } from "./live-quotes.ts";

test("toQuotes는 모양이 맞는 줄만 받아요", () => {
  const q = toQuotes([
    { stock_id: "K9001", price: "12345", change_pct: "-1.5", quoted_at: "2026-12-10T01:00:00Z" },
    { stock_id: "K9002", price: 500, change_pct: null, quoted_at: "2026-12-10T01:00:00Z" },
    { stock_id: "K9003", price: 0, change_pct: 1 },
    { stock_id: 7, price: 10 },
    null,
  ]);
  assert.deepEqual([...q.keys()], ["K9001", "K9002"]);
  assert.deepEqual(q.get("K9001"), { price: 12345, pct: -1.5, at: "2026-12-10T01:00:00Z" });
  assert.equal(q.get("K9002").pct, null);
  assert.equal(toQuotes(null).size, 0);
});

test("글 모양", () => {
  assert.equal(priceText(1402000), "1,402,000");
  assert.equal(rateText(2.24), "+2.24%");
  assert.equal(rateText(-1.1), "-1.10%");
  assert.equal(rateText(0), "0.00%");
  assert.equal(rateText(-0.001), "0.00%");
});

test("withQuote는 '원'을 지키고 up을 다시 정해요", () => {
  const row = { name: "가", price: "1,000원", rate: "+1.00%", up: true };
  assert.deepEqual(withQuote(row, { price: 980, pct: -2, at: "" }), { name: "가", price: "980원", rate: "-2.00%", up: false });
  assert.deepEqual(withQuote({ price: "1,000", rate: "0.00%" }, { price: 1200, pct: 20, at: "" }), { price: "1,200", rate: "+20.00%" });
  assert.equal(withQuote(row, undefined), row);
  assert.deepEqual(withQuote(row, { price: 990, pct: null, at: "" }), { ...row, price: "990원" });
});

test("newerQuotes는 종목마다 받은 시각이 늦은 값을 써요", () => {
  const polled = new Map([
    ["K9001", { price: 100, pct: 1, at: "2026-12-10T01:00:10Z" }],
    ["K9002", { price: 200, pct: 2, at: "2026-12-10T01:00:10Z" }],
  ]);
  const live = new Map([
    ["K9001", { price: 101, pct: 1.5, at: "2026-12-10T01:00:12Z" }],
    ["K9002", { price: 199, pct: 1.9, at: "2026-12-10T01:00:05Z" }],
    ["K9009", { price: 9, pct: 0, at: "2026-12-10T01:00:12Z" }],
  ]);
  const q = newerQuotes(["K9001", "K9002", "K9003"], polled, live);
  assert.equal(q.get("K9001").price, 101);
  assert.equal(q.get("K9002").price, 200);
  assert.equal(q.has("K9009"), false);
  assert.equal(newerQuotes(["K9003"], null, new Map()), null);
  assert.equal(newerQuotes(["K9009"], null, live).get("K9009").price, 9);
});

test("flashDir는 칸 값이 커지면 up, 작아지면 down", () => {
  assert.equal(cellNumber("205,500원"), 205500);
  assert.equal(cellNumber("-1.10%"), -1.1);
  assert.equal(flashDir("205,500원", "205,600원"), "up");
  assert.equal(flashDir("+1.20%", "-0.30%"), "down");
  assert.equal(flashDir("0.00%", "0.00%"), null);
  assert.equal(flashDir("", "100"), null);
});

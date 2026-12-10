// 종목 로고 시험. 돌리기: npm test (nest 폴더에서).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { STOCK_LOGOS, logoFirst, stockLogo } from "./stock-logos.ts";

test("로고 표의 종목 id는 섹터 DB 파일에 있고, 그림 파일도 있어요", () => {
  const csv = readFileSync(
    new URL("../../report/data/reference/stocks.csv", import.meta.url),
    "utf8",
  );
  const [head, ...rows] = csv.trim().split("\n");
  const col = head.split(",").indexOf("id");
  assert.ok(col >= 0);
  const ids = new Set(rows.map((r) => r.split(",")[col]));
  for (const [id, src] of Object.entries(STOCK_LOGOS)) {
    assert.ok(ids.has(id), id);
    assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src);
  }
  assert.equal(stockLogo("없는 종목"), null);
});

test("로고가 있는 종목이 먼저, 같은 쪽끼리는 순서를 정하지 않아요", () => {
  const withLogo = Object.keys(STOCK_LOGOS)[0];
  const other = Object.keys(STOCK_LOGOS)[1];
  assert.ok(logoFirst(withLogo, "없는 종목") < 0);
  assert.ok(logoFirst("없는 종목", withLogo) > 0);
  assert.equal(logoFirst(withLogo, other), 0);
  assert.equal(logoFirst("없는 종목", "또 없는 종목"), 0);
  // 받은 순서(시가총액순)는 같은 쪽 안에서 그대로예요.
  const rows = ["없음1", withLogo, "없음2", other];
  const sorted = rows.map((id, i) => ({ id, i })).sort((a, b) => logoFirst(a.id, b.id) || a.i - b.i).map((r) => r.id);
  assert.deepEqual(sorted, [withLogo, other, "없음1", "없음2"]);
});

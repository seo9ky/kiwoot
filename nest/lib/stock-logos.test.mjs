// 종목 로고 시험. 돌리기: npm test (nest 폴더에서).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { STOCK_LOGOS, stockLogo } from "./stock-logos.ts";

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

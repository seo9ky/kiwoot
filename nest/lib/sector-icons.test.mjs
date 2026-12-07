// 섹터 칩 그림 시험. 돌리기: npm test (nest 폴더에서).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { SECTOR_ICON_ORDER, sectorIcon } from "./sector-icons.ts";

test("섹터 그림 표는 섹터 DB 파일의 62개와 이름·순서가 같아요", () => {
  const csv = readFileSync(
    new URL("../../report/data/reference/sectors.csv", import.meta.url),
    "utf8",
  );
  const [head, ...rows] = csv.trim().split("\n");
  const col = head.split(",").indexOf("name");
  const names = rows.map((r) => r.split(",")[col]);
  assert.equal(names.length, 62);
  assert.deepEqual([...SECTOR_ICON_ORDER], names);
});

test("섹터마다 그림 파일이 있고, 없는 이름은 null이에요", () => {
  for (const name of SECTOR_ICON_ORDER) {
    const src = sectorIcon(name);
    assert.ok(src, name);
    assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src);
  }
  assert.equal(sectorIcon("없는 섹터"), null);
});

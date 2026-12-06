// 08 둥지 목록 조회 조건(09 · 10 · 11 · 13) 계산 시험. 돌리기: npm test (nest 폴더에서). 둥지 번호는 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayLabel,
  filterCount,
  monthGrid,
  NO_FILTER,
  pageCount,
  pageList,
  passesFilter,
  sectorSummary,
  seoulDay,
  sortSectors,
} from "./board-filter.ts";

test("seoulDay는 서울 날짜로 바꿔요", () => {
  assert.equal(seoulDay("2026-11-30T15:30:00Z"), "2026-12-01");
  assert.equal(seoulDay("2026-11-30T14:59:00Z"), "2026-11-30");
});

test("dayLabel", () => {
  assert.equal(dayLabel("2026-12-01"), "12월 1일");
});

test("monthGrid: 2026년 12월은 피그마 11처럼 11/29부터 1/2까지 5주", () => {
  const g = monthGrid(2026, 12);
  assert.equal(g.length, 5);
  assert.deepEqual(g[0][0], { day: "2026-11-29", date: 29, inMonth: false });
  assert.deepEqual(g[0][2], { day: "2026-12-01", date: 1, inMonth: true });
  assert.deepEqual(g[4][6], { day: "2027-01-02", date: 2, inMonth: false });
  for (const w of g) assert.equal(w.length, 7);
});

test("monthGrid: 2026년 8월은 6주", () => {
  assert.equal(monthGrid(2026, 8).length, 6);
});

test("sortSectors: 숫자 · 영문 · 한글 순", () => {
  assert.deepEqual(sortSectors(["가구", "AI", "2차전지", "IT기기", "AI"]), [
    "2차전지",
    "AI",
    "IT기기",
    "가구",
  ]);
});

test("sectorSummary", () => {
  assert.equal(sectorSummary([]), null);
  assert.equal(sectorSummary(["반도체"]), "반도체");
  assert.equal(sectorSummary(["소프트웨어", "반도체"]), "반도체 외 1개");
});

test("passesFilter", () => {
  const marks = { scraps: new Set([1]), joined: new Set([2]) };
  const a = { id: 1, sectorNames: ["반도체", "AI"], day: "2026-12-01" };
  const b = { id: 2, sectorNames: ["2차전지"], day: "2026-12-02" };
  assert.equal(passesFilter(a, NO_FILTER, marks), true);
  assert.equal(
    passesFilter(b, { ...NO_FILTER, scrapOnly: true }, marks),
    false,
  );
  assert.equal(
    passesFilter(b, { ...NO_FILTER, joinedOnly: true }, marks),
    true,
  );
  assert.equal(
    passesFilter(a, { ...NO_FILTER, sectors: ["AI", "조선"] }, marks),
    true,
  );
  assert.equal(
    passesFilter(b, { ...NO_FILTER, sectors: ["AI"] }, marks),
    false,
  );
  assert.equal(
    passesFilter(a, { ...NO_FILTER, day: "2026-12-02" }, marks),
    false,
  );
  assert.equal(
    filterCount({ ...NO_FILTER, sectors: ["AI"], day: "2026-12-01" }),
    2,
  );
});

test("pageList: 피그마 14처럼 1쪽이면 1 2 3 4 5 … 32", () => {
  assert.deepEqual(pageList(1, 32), [1, 2, 3, 4, 5, "…", 32]);
  assert.deepEqual(pageList(10, 32), [1, "…", 8, 9, 10, 11, 12, "…", 32]);
  assert.deepEqual(pageList(32, 32), [1, "…", 28, 29, 30, 31, 32]);
  assert.deepEqual(pageList(2, 3), [1, 2, 3]);
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(5), 2);
});

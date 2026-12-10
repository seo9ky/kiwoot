// 08 둥지 목록 조회 조건(09 · 10 · 11 · 13) 계산 시험. 돌리기: npm test (nest 폴더에서). 둥지 번호는 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayLabel,
  filterCount,
  matchesSearch,
  monthGrid,
  NO_FILTER,
  pageCount,
  pageList,
  parseSearch,
  passesFilter,
  searchSectors,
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
    false, // 12/10부터 고른 섹터가 모두 든 둥지만(교집합)
  );
  assert.equal(
    passesFilter(a, { ...NO_FILTER, sectors: ["AI", "반도체"] }, marks),
    true,
  );
  assert.equal(
    passesFilter(b, { ...NO_FILTER, sectors: ["AI"] }, marks),
    false,
  );
  assert.equal(
    passesFilter(a, { ...NO_FILTER, dayFrom: "2026-12-02", dayTo: "2026-12-02" }, marks),
    false,
  );
  // 기간(양 끝 포함)
  const range = { ...NO_FILTER, dayFrom: "2026-11-30", dayTo: "2026-12-01" };
  assert.equal(passesFilter(a, range, marks), true);
  assert.equal(passesFilter(b, range, marks), false);
  assert.equal(
    filterCount({ ...NO_FILTER, sectors: ["AI"], dayFrom: "2026-12-01", dayTo: "2026-12-01" }),
    2,
  );
});

test("pickDay: 하루 또는 기간", async () => {
  const { pickDay, dayRangeLabel } = await import("./board-filter.ts");
  const one = pickDay(null, "2026-12-05");
  assert.deepEqual(one, { from: "2026-12-05", to: "2026-12-05" });
  assert.equal(pickDay(one, "2026-12-05"), null);
  assert.deepEqual(pickDay(one, "2026-12-09"), { from: "2026-12-05", to: "2026-12-09" });
  assert.deepEqual(pickDay(one, "2026-12-01"), { from: "2026-12-01", to: "2026-12-05" });
  const range = { from: "2026-12-01", to: "2026-12-05" };
  assert.deepEqual(pickDay(range, "2026-12-03"), { from: "2026-12-03", to: "2026-12-03" });
  assert.equal(dayRangeLabel("2026-12-01", "2026-12-01"), "12월 1일");
  assert.equal(dayRangeLabel("2026-12-01", "2026-12-05"), "12월 1일 ~ 12월 5일");
});

// 검색: 둥지 글(나라 · 섹터 · 제목)과 열린 날. 제목은 지어낸 값이에요.
const dec6 = { keys: "한국 AI 콘텐츠 시험 제목 열린", day: "2026-12-06" };
const nov25 = { keys: "미국 반도체 닫힌", day: "2026-11-25" };
const dec16 = { keys: "한국 IT기기 닫힌", day: "2026-12-16" };
const jan2 = { keys: "한국 조선 닫힌", day: "2027-01-02" };
const found = (q, ...nests) =>
  nests.filter((n) => matchesSearch(n, parseSearch(q))).map((n) => n.day);

test("검색: 날짜는 쓴 날과 그날만 맞아요", () => {
  for (const q of ["12/6", "12/06", "12월 6일", "12월6일", "12 / 6", "2026-12-06", "2026.12.6", "2026년 12월 6일"])
    assert.deepEqual(found(q, dec6, nov25, dec16, jan2), ["2026-12-06"], q);
  // 글자 일부로 찾지 않아요: '1/2'는 11/25 · 12/16에 걸리지 않고 1월 2일만
  assert.deepEqual(found("1/2", dec6, nov25, dec16, jan2), ["2027-01-02"]);
  assert.deepEqual(found("2027-12-06", dec6), []);
  // 달만 · 날짜만
  assert.deepEqual(found("12월", dec6, nov25, dec16, jan2), ["2026-12-06", "2026-12-16"]);
  assert.deepEqual(found("6일", dec6, nov25, dec16, jan2), ["2026-12-06"]);
  // 날짜가 아닌 숫자 모양은 글로 찾아서 아무것도 걸리지 않아요
  assert.deepEqual(found("13/45", dec6, nov25, dec16, jan2), []);
});

test("검색: 글은 대소문자를 가리지 않고, 낱말이 모두 맞아야 해요", () => {
  assert.deepEqual(found("ai", dec6, nov25), ["2026-12-06"]);
  assert.deepEqual(found("It기기", dec16), ["2026-12-16"]);
  assert.deepEqual(found("한국 12/16", dec6, dec16, jan2), ["2026-12-16"]);
  assert.deepEqual(found("한국 반도체", dec6, nov25), []);
  assert.deepEqual(found("   ", dec6, nov25), ["2026-12-06", "2026-11-25"]);
  assert.deepEqual(parseSearch("  AI  12월 6일 "), [
    { kind: "word", text: "ai" },
    { kind: "day", year: null, month: 12, date: 6 },
  ]);
});

test("searchSectors: 섹터 이름 검색은 대소문자를 가리지 않아요", () => {
  const all = ["2차전지", "AI", "IT기기", "가구"];
  assert.deepEqual(searchSectors(all, "ai"), ["AI"]);
  assert.deepEqual(searchSectors(all, " it "), ["IT기기"]);
  assert.deepEqual(searchSectors(all, ""), all);
});

test("pageList: 피그마 14처럼 1쪽이면 1 2 3 4 5 … 32", () => {
  assert.deepEqual(pageList(1, 32), [1, 2, 3, 4, 5, "…", 32]);
  assert.deepEqual(pageList(10, 32), [1, "…", 8, 9, 10, 11, 12, "…", 32]);
  assert.deepEqual(pageList(32, 32), [1, "…", 28, 29, 30, 31, 32]);
  assert.deepEqual(pageList(2, 3), [1, 2, 3]);
  // 좁은 화면: 지금 쪽 둘레 3개
  assert.deepEqual(pageList(1, 32, 3), [1, 2, 3, "…", 32]);
  assert.deepEqual(pageList(10, 32, 3), [1, "…", 9, 10, 11, "…", 32]);
  assert.deepEqual(pageList(32, 32, 3), [1, "…", 30, 31, 32]);
  assert.deepEqual(pageList(3, 5, 3), [1, 2, 3, 4, 5]);
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(5), 2);
});

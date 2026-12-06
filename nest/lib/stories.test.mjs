// 04 스토리 줄 규칙 시험. 돌리기: npm test (nest 폴더에서)
// 시각과 둥지는 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  agoLabel,
  BUBBLE_MIN_WIDTH,
  BUBBLE_TEXT_MAX,
  bubbleBoxWidth,
  bubbleLines,
  bubbleTextWidth,
  glyphUnits,
  remainingRatio,
  ringArc,
  splitStories,
  storyRing,
  thumbnailSrc,
} from "./stories.ts";
import { addSeen, formatSeen, parseSeen } from "./seen.ts";

const NOW = new Date("2026-12-06T12:00:00Z");
const h = (hours) => new Date(NOW.getTime() + hours * 3600_000).toISOString();

test("열린 둥지와 5일 안에 닫힌 둥지만, 새것부터", () => {
  const nests = [
    { id: 1, openedAt: h(-2), closesAt: h(22), closedAt: null }, // 열림
    { id: 2, openedAt: h(-0.5), closesAt: h(23.5), closedAt: null }, // 열림(더 새것)
    { id: 3, openedAt: h(-30), closesAt: h(-6), closedAt: null }, // 시각이 지나 닫힘
    { id: 4, openedAt: h(-10), closesAt: h(14), closedAt: h(-1) }, // 운영자가 닫음
    { id: 5, openedAt: h(-24 * 7), closesAt: h(-24 * 6), closedAt: null }, // 6일 전에 닫힘 → 빠짐
  ];
  const { open, closed } = splitStories(nests, NOW);
  assert.deepEqual(open.map((n) => n.id), [2, 1]);
  assert.deepEqual(closed.map((n) => n.id), [4, 3]);
});

test("열린 뒤 지난 시간", () => {
  assert.equal(agoLabel(h(0), NOW), "방금");
  assert.equal(agoLabel(h(-29 / 60), NOW), "29분 전");
  assert.equal(agoLabel(h(-2.5), NOW), "2시간 전");
  assert.equal(agoLabel(h(-49), NOW), "2일 전");
});

test("남은 시간 비율", () => {
  assert.equal(remainingRatio({ openedAt: h(-6), closesAt: h(18), closedAt: null }, NOW), 0.75);
  assert.equal(remainingRatio({ openedAt: h(-6), closesAt: h(18), closedAt: h(-1) }, NOW), 0);
  assert.equal(remainingRatio({ openedAt: h(-30), closesAt: h(-6), closedAt: null }, NOW), 0);
});

test("말풍선: 피그마 04의 다섯 말풍선과 같아요", () => {
  assert.deepEqual(bubbleLines(["반도체", "AI", "소프트웨어"]), ["반도체 · AI ·", "소프트웨어"]);
  assert.deepEqual(bubbleLines(["2차전지", "수소에너지"]), ["2차전지 ·", "수소에너지"]);
  assert.deepEqual(bubbleLines(["반도체"]), ["반도체"]);
  assert.deepEqual(bubbleLines(["AI"]), ["AI"]);
  assert.deepEqual(bubbleLines(["반도체", "2차전지"]), ["반도체 ·", "2차전지"]);
  assert.deepEqual(bubbleLines(["로봇", "자동차"]), ["로봇 ·", "자동차"]);
});

test("말풍선 폭: 피그마 04의 일곱 말풍선과 같아요(글 상자 · 말풍선)", () => {
  const figma = [
    [["반도체 · AI ·", "소프트웨어"], 58, 74],
    [["2차전지 ·", "수소에너지"], 50, 66],
    [["반도체"], 30, 52],
    [["AI"], 10, 52],
    [["신재생"], 30, 52],
    [["반도체 ·", "2차전지"], 38, 54],
    [["로봇 ·", "자동차"], 30, 52],
  ];
  for (const [lines, text, box] of figma) {
    assert.equal(bubbleTextWidth(lines), text, lines.join("/"));
    assert.equal(bubbleBoxWidth(lines), box, lines.join("/"));
  }
  assert.equal(bubbleBoxWidth([]), BUBBLE_MIN_WIDTH);
});

test("말풍선 폭: 섹터 이름 62개와 '외 N'의 모든 글자를 폭 표가 알아요", () => {
  const csv = readFileSync(new URL("../../report/data/reference/sectors.csv", import.meta.url), "utf8");
  const names = csv.trim().split("\n").slice(1).map((l) => l.split(",")[2]);
  const unknown = [...new Set(names.join("") + " ·외0123456789")].filter((ch) => glyphUnits(ch) === null);
  assert.deepEqual(unknown, []);
});

test("말풍선: 첫 줄이 넘치면 첫 섹터만 첫 줄에", () => {
  assert.deepEqual(bubbleLines(["디스플레이", "반도체", "AI"]), ["디스플레이 ·", "반도체 · AI"]);
});

test("말풍선: 섹터 62개의 어떤 짝·세 개도 두 줄, 한 줄 70px 안, 빠진 섹터는 '외 N'으로 셈", () => {
  const csv = readFileSync(new URL("../../report/data/reference/sectors.csv", import.meta.url), "utf8");
  const names = csv.trim().split("\n").slice(1).map((l) => l.split(",")[2]);
  assert.equal(names.length, 62);
  let n = 0;
  let shortened = 0;
  for (const a of names)
    for (const b of names)
      for (const c of [null, ...names]) {
        if (a === b || c === a || c === b) continue;
        const given = c ? [a, b, c] : [a, b];
        const lines = bubbleLines(given);
        for (const l of lines) assert.ok(bubbleTextWidth([l]) <= BUBBLE_TEXT_MAX, l);
        assert.equal(lines.length, 2, lines.join("/"));
        // 보이는 섹터는 앞에서부터 차례로, 빠진 수는 '외 N'의 N과 같아요
        const m = lines[1].match(/^(.*) 외 (\d+)$/);
        const shown = [lines[0].replace(/ ·$/, ""), ...(m ? m[1] : lines[1]).split(" · ")]
          .flatMap((x) => x.split(" · "))
          .map((x) => x.replace(/ ·$/, ""));
        assert.deepEqual(shown, given.slice(0, shown.length), lines.join("/"));
        assert.equal(shown.length + (m ? Number(m[2]) : 0), given.length, lines.join("/"));
        if (m) shortened++;
        n++;
      }
  assert.ok(n > 200000);
  assert.ok(shortened > 0);
});

test("말풍선: 마지막 섹터만 둘째 줄, 두 줄에 안 들어가면 '외 N'", () => {
  assert.deepEqual(bubbleLines(["반도체"]), ["반도체"]);
  assert.deepEqual(bubbleLines(["반도체", "AI", "소프트웨어"]), ["반도체 · AI ·", "소프트웨어"]);
  assert.deepEqual(bubbleLines(["2차전지", "수소에너지"]), ["2차전지 ·", "수소에너지"]);
  assert.deepEqual(bubbleLines(["부동산", "은행", "건설"]), ["부동산 · 은행 ·", "건설"]);
  assert.deepEqual(bubbleLines(["디스플레이", "소프트웨어", "제약바이오"]), [
    "디스플레이 ·",
    "소프트웨어 외 1",
  ]);
  assert.deepEqual(bubbleLines(["반도체", "2차전지", "자동차"]), ["반도체 ·", "2차전지 외 1"]);
  assert.deepEqual(bubbleLines(["반도체", "2차전지", "자동차", "AI"]), ["반도체 ·", "2차전지 외 2"]);
  assert.deepEqual(bubbleLines([]), []);
});

test("테두리 호: 12시에서 시계 방향", () => {
  assert.deepEqual(ringArc(0), { kind: "none" });
  assert.deepEqual(ringArc(1), { kind: "full" });
  assert.equal(ringArc(0.25).d, "M 34 1.5 A 32.5 32.5 0 0 1 66.5 34");
  assert.equal(ringArc(0.75).d, "M 34 1.5 A 32.5 32.5 0 1 1 1.5 34");
});

test("테두리 모양: 들어가 봤으면 연회색", () => {
  assert.equal(storyRing(true, false), "open-unread");
  assert.equal(storyRing(false, false), "closed-unread");
  assert.equal(storyRing(true, true), "read");
  assert.equal(storyRing(false, true), "read");
});

test("읽음 쿠키", () => {
  assert.deepEqual(parseSeen(undefined), []);
  assert.deepEqual(parseSeen("3.2.x.-1.0.7"), [3, 2, 7]);
  assert.deepEqual(addSeen([3, 2, 1], 2), [2, 3, 1]);
  assert.equal(formatSeen(addSeen([], 5)), "5");
  assert.equal(addSeen(Array.from({ length: 100 }, (_, i) => i + 1), 500).length, 100);
});

test("원 안 그림: svg만 data 주소로, 아니면 회색 원", () => {
  assert.equal(thumbnailSrc(null), null);
  assert.equal(thumbnailSrc(""), null);
  assert.equal(thumbnailSrc("<script>1</script>"), null);
  assert.equal(thumbnailSrc("<svg" + " ".repeat(20001) + "/>"), null);
  const src = thumbnailSrc('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56"><circle r="1"/></svg>');
  assert.ok(src.startsWith("data:image/svg+xml;charset=utf-8,%3Csvg"));
  assert.ok(!src.includes("<") && !src.includes('"'));
});

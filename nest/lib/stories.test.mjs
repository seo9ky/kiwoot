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
  isOpenAt,
  splitStories,
  storyRing,
  thumbnailSrc,
} from "./stories.ts";
import {
  addSeen,
  formatSeen,
  parseSeen,
  parseSeenCookie,
  SEEN_COOKIE,
  seenClearLine,
  seenCookieLine,
  seenCookieRaw,
} from "./seen.ts";

const NOW = new Date("2026-12-06T12:00:00Z");
const h = (hours) => new Date(NOW.getTime() + hours * 3600_000).toISOString();

test("열린 둥지와 닫힌 둥지를 합쳐 최근에 열린 10개, 열린 둥지가 앞", () => {
  const nests = [
    { id: 1, openedAt: h(-2), closesAt: h(22), closedAt: null }, // 열림
    { id: 2, openedAt: h(-0.5), closesAt: h(23.5), closedAt: null }, // 열림(더 새것)
    { id: 3, openedAt: h(-30), closesAt: h(-6), closedAt: null }, // 시각이 지나 닫힘
    { id: 4, openedAt: h(-10), closesAt: h(14), closedAt: h(-1) }, // 운영자가 닫음
    ...[5, 6, 7, 8, 9, 10, 11].map((id) => ({
      id,
      openedAt: h(-24 * id), // 오래 전에 닫혀도 10개 안이면 보여요
      closesAt: h(-24 * id + 24),
      closedAt: null,
    })),
    { id: 12, openedAt: h(-24 * 30), closesAt: h(-24 * 29), closedAt: null }, // 열한째 → 빠짐
  ];
  const { open, closed } = splitStories(nests, NOW);
  assert.deepEqual(open.map((n) => n.id), [2, 1]);
  assert.deepEqual(closed.map((n) => n.id), [4, 3, 5, 6, 7, 8, 9, 10]);
  assert.equal(open.length + closed.length, 10);
});

test("하루에 10개 넘게 열리면 열린 둥지도 새것 10개만", () => {
  const nests = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    openedAt: h(-(i + 1)),
    closesAt: h(23 - i),
    closedAt: null,
  }));
  const { open, closed } = splitStories(nests, NOW);
  assert.deepEqual(open.map((n) => n.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(closed.length, 0);
});

test("열려 있는지: 운영자가 닫지 않았고 닫히는 시각 전(clock.isOpen도 이 규칙)", () => {
  assert.equal(isOpenAt(h(1), null, NOW), true);
  assert.equal(isOpenAt(h(0), null, NOW), false); // 닫히는 바로 그 시각에는 닫힘
  assert.equal(isOpenAt(h(-1), null, NOW), false);
  assert.equal(isOpenAt(h(5), h(-1), NOW), false); // 운영자가 일찍 닫음
});

test("열린 뒤 지난 시간", () => {
  assert.equal(agoLabel(h(0), NOW), "방금");
  assert.equal(agoLabel(h(-29 / 60), NOW), "29분 전");
  assert.equal(agoLabel(h(-2.5), NOW), "2시간 전");
  assert.equal(agoLabel(h(-49), NOW), "2일 전");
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

test("읽음 쿠키: 깨진 값이 와도 멈추지 않고 번호만", () => {
  // 아무 글, 숫자처럼 보이는 다른 표기(1e3, 0x10, 앞 0, 빈칸, 음수, 0), 안전한 정수를 넘는 수
  assert.deepEqual(parseSeen("hello world"), []);
  assert.deepEqual(parseSeen("1e3.0x10.007. 5.5 .-3.0.2.1.9007199254740993"), [2, 1]);
  assert.deepEqual(parseSeen("9007199254740991"), [9007199254740991]);
  // 겹친 번호는 한 번만, 100개까지
  assert.deepEqual(parseSeen("4.4.3.4"), [4, 3]);
  assert.equal(parseSeen(Array.from({ length: 300 }, (_, i) => i + 1).join(".")).length, 100);
  // 아주 긴 값: 앞부분만 읽고, 자른 자리의 반쪽 번호는 버려요
  const long = `${"12.".repeat(700)}123456789`; // 2,109자
  assert.deepEqual(parseSeen(long), [12]);
  assert.deepEqual(parseSeen(`${"7".repeat(5000)}.3`), []);
  assert.deepEqual(parseSeen("x".repeat(100_000)), []);
  // 쿠키 머리글에서 값 찾기
  assert.equal(seenCookieRaw(`a=1; ${SEEN_COOKIE}=3.2; b=2`), "3.2");
  assert.equal(seenCookieRaw(`${SEEN_COOKIE}x=9; ${SEEN_COOKIE}=5`), "5");
  assert.equal(seenCookieRaw("a=1"), "");
  assert.equal(seenCookieRaw(undefined), "");
  // % 표기: 풀 수 있으면 풀고, 깨져 있으면 그대로 읽어요
  assert.deepEqual(parseSeenCookie("3%2E2"), [3, 2]);
  assert.deepEqual(parseSeenCookie("12.%E0%A4%A.34"), [12, 34]);
  assert.deepEqual(parseSeenCookie("%"), []);
  assert.deepEqual(parseSeenCookie(""), []);
  // 쓰는 줄
  assert.equal(
    seenCookieLine([5, 3]),
    `${SEEN_COOKIE}=5.3; path=/; max-age=2592000; samesite=lax`,
  );
  // 지우는 줄: 같은 이름 · 같은 path, 바로 만료
  assert.equal(seenClearLine(), `${SEEN_COOKIE}=; path=/; max-age=0; samesite=lax`);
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

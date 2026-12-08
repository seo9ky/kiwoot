// 채팅 시트 끌기 계산 시험. 돌리기: npm test (nest 폴더에서)
// 높이는 지어낸 값이에요(접힘 56 · 중간 286 · 전체 800).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dragHeight, releaseMode, TAP } from "./sheet-drag.ts";

const H = { mini: 56, half: 286, full: 800 };

test("끄는 동안 높이는 접힘과 전체 사이로 묶여요", () => {
  assert.equal(dragHeight(286, 100, H), 186);
  assert.equal(dragHeight(286, 1000, H), 56);
  assert.equal(dragHeight(286, -1000, H), 800);
});

test("조금만 움직이면 누른 것으로 봐요", () => {
  assert.equal(releaseMode("half", 286, 3, H), TAP.half);
  assert.equal(releaseMode("full", 800, -5, H), TAP.full);
  assert.equal(releaseMode("mini", 56, 0, H), TAP.mini);
});

test("놓은 높이에서 가장 가까운 높이로 가요", () => {
  assert.equal(releaseMode("full", 800, 700, H), "mini"); // 전체에서 맨 아래까지 → 접힘
  assert.equal(releaseMode("full", 800, 480, H), "half"); // 320 → 중간
  assert.equal(releaseMode("mini", 56, -700, H), "full"); // 접힘에서 맨 위까지 → 전체
  assert.equal(releaseMode("mini", 56, -200, H), "half");
});

test("한 칸 거리보다 많이 끌었는데 그대로면 끈 쪽으로 한 칸", () => {
  assert.equal(releaseMode("half", 286, 60, H), "mini");
  assert.equal(releaseMode("half", 286, -60, H), "full");
  assert.equal(releaseMode("full", 800, 60, H), "half");
  assert.equal(releaseMode("mini", 56, 60, H), "mini"); // 더 내려갈 곳 없음
});

test("한 칸 거리 안에서 놓으면 그대로예요", () => {
  assert.equal(releaseMode("half", 286, 20, H), "half");
  assert.equal(releaseMode("half", 286, -30, H), "half");
});

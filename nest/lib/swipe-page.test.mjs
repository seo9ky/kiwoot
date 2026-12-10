// 08 둥지 보관함 좌우 넘기기 시험. 돌리기: npm test (nest 폴더에서)
import { test } from "node:test";
import assert from "node:assert/strict";
import { dragOffset, releaseTarget, swipeTarget } from "./swipe-page.ts";

test("왼쪽으로 밀면 다음 쪽, 오른쪽이면 이전 쪽", () => {
  assert.equal(swipeTarget(-80, 5, 1, 3), 2);
  assert.equal(swipeTarget(80, 5, 2, 3), 1);
});

test("짧거나 세로에 가까운 끌기는 넘기지 않아요", () => {
  assert.equal(swipeTarget(-30, 0, 1, 3), null);
  assert.equal(swipeTarget(-80, 70, 1, 3), null);
});

test("첫 쪽 · 끝 쪽 밖으로는 안 가요", () => {
  assert.equal(swipeTarget(80, 0, 1, 3), null);
  assert.equal(swipeTarget(-80, 0, 3, 3), null);
  assert.equal(swipeTarget(-80, 0, 1, 1), null);
});

test("폭이 넓으면 폭의 20%는 끌어야 넘어가요", () => {
  // 폭 400 → 80px
  assert.equal(releaseTarget(-70, 0, 0, 400, 1, 3), null);
  assert.equal(releaseTarget(-90, 0, 0, 400, 1, 3), 2);
});

test("빠르게 튕기면 짧게 끌어도 넘어가요", () => {
  assert.equal(releaseTarget(-30, 0, -0.6, 400, 1, 3), 2);
  assert.equal(releaseTarget(30, 0, 0.6, 400, 2, 3), 1);
  // 너무 짧으면 튕겨도 그대로
  assert.equal(releaseTarget(-10, 0, -0.9, 400, 1, 3), null);
});

test("끈 쪽과 반대로 튕기며 놓으면 넘기지 않아요", () => {
  assert.equal(releaseTarget(-150, 0, 0.6, 400, 1, 3), null);
});

test("끝에서는 덜 따라와요", () => {
  assert.equal(dragOffset(-40, 1, 3), -40);
  assert.equal(dragOffset(40, 1, 3), 10);
  assert.equal(dragOffset(-40, 3, 3), -10);
});

test("폭을 알면 한 쪽 넘게는 끌리지 않아요", () => {
  assert.equal(dragOffset(-500, 1, 3, 400), -400);
  assert.equal(dragOffset(500, 2, 3, 400), 400);
});

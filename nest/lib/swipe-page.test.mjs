// 08 둥지 보관함 좌우 넘기기 시험. 돌리기: npm test (nest 폴더에서)
import { test } from "node:test";
import assert from "node:assert/strict";
import { dragOffset, swipeTarget } from "./swipe-page.ts";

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

test("끝에서는 덜 따라와요", () => {
  assert.equal(dragOffset(-40, 1, 3), -40);
  assert.equal(dragOffset(40, 1, 3), 10);
  assert.equal(dragOffset(-40, 3, 3), -10);
});

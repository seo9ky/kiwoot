import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORY_NAMES } from "./categories.ts";
import { CATEGORY_TEXT } from "./rules.ts";

test("화면용 구분 이름은 둥지 지킴이 규칙의 구분 이름과 같아요", () => {
  assert.deepEqual(CATEGORY_NAMES, CATEGORY_TEXT);
});

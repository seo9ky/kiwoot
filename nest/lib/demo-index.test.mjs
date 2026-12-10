// 지수 칸의 지어낸 등락률 시험. 돌리기: npm test (nest 폴더에서).
import { test } from "node:test";
import assert from "node:assert/strict";
import { INDEX_MAX_PCT, INDEX_STEP_MS, indexBase, indexTick, wavePct, wavePrice } from "./demo-index.ts";

test("기준 값을 읽어요", () => {
  assert.equal(indexBase("5,518.27"), 5518.27);
  assert.equal(indexBase("756.13"), 756.13);
});

test("등락률은 끝을 벗어나지 않고, 값 · 부호 · 방향이 서로 맞아요", () => {
  const base = 5518.27;
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const x = indexTick("코스피", base, i * INDEX_STEP_MS);
    const pct = Number(x.rate.replace("%", ""));
    assert.ok(Math.abs(pct) <= INDEX_MAX_PCT, x.rate);
    assert.equal(Math.sign(pct), x.dir);
    assert.match(x.rate, /^(0\.00|[+-]\d\.\d\d)%$/);
    const value = Number(x.value.replace(/,/g, ""));
    assert.ok(Math.abs(value - base * (1 + pct / 100)) < 0.006, x.value);
    seen.add(x.rate);
  }
  assert.ok(seen.size > 100);
});

test("같은 시각이면 같은 값, 지수마다 다른 값이에요", () => {
  const now = 1_797_000_000_000;
  assert.deepEqual(indexTick("코스닥", 756.13, now), indexTick("코스닥", 756.13, now + INDEX_STEP_MS - 1 - (now % INDEX_STEP_MS)));
  let differ = 0;
  for (let i = 0; i < 50; i++) {
    const t = now + i * INDEX_STEP_MS;
    if (indexTick("코스피", 100, t).rate !== indexTick("코스닥", 100, t).rate) differ++;
  }
  assert.ok(differ > 40);
});

test("보유종목의 지어낸 현재가는 적어 둔 값 둘레에서 움직여요", () => {
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const t = i * INDEX_STEP_MS;
    const kr = wavePrice("K0002", 186900, "kr", t);
    const us = wavePrice("U0001", 131.24, "us", t);
    assert.equal(kr % 100, 0);
    assert.ok(Math.abs(kr / 186900 - 1) <= (INDEX_MAX_PCT + 0.05) / 100, String(kr));
    assert.equal(us, Math.round(us * 100) / 100);
    assert.ok(Math.abs(us / 131.24 - 1) <= (INDEX_MAX_PCT + 0.05) / 100, String(us));
    assert.ok(Math.abs(wavePct("U0001", t)) <= INDEX_MAX_PCT);
    seen.add(us);
  }
  assert.ok(seen.size > 50);
});

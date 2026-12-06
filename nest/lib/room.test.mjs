// 05 · 06 화면 계산 시험. 돌리기: npm test (nest 폴더에서). 닉네임·시각은 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  BAR_WIDTH,
  BIRD_COUNT,
  birdAvatar,
  chatTime,
  leftLabel,
  postTime,
  signalBar,
} from "./room.ts";

test("신호 막대 폭이 피그마 05의 줄과 같아요", () => {
  const w = (d, n, u) => signalBar(d, n, u).map((p) => p.width);
  assert.deepEqual(w(1, 2, 3), [13, 25, 38]); // 엔비디아
  assert.deepEqual(w(0, 4, 2), [52, 26]); // 삼성전자
  assert.deepEqual(w(2, 4, 0), [26, 52]); // SK하이닉스
  assert.deepEqual(w(1, 3, 2), [13, 38, 25]); // TSMC
  assert.deepEqual(w(0, 3, 3), [39, 39]); // 브로드컴
  assert.deepEqual(w(1, 4, 1), [13, 51, 12]); // AMD (피그마는 반올림으로 13 · 51 · 13, 둘째 틈이 1px)
  assert.deepEqual(w(1, 5, 0), [13, 65]); // 텍사스 인스트루먼츠
  assert.deepEqual(w(3, 2, 1), [38, 25, 13]); // 어플라이드
});

test("신호 막대는 칸과 틈을 더하면 늘 80px이고, 0건은 빈 막대예요", () => {
  for (let d = 0; d <= 12; d++)
    for (let n = 0; n <= 12; n++)
      for (let u = 0; u <= 12; u++) {
        const parts = signalBar(d, n, u);
        if (d + n + u === 0) {
          assert.equal(parts.length, 0);
          continue;
        }
        const sum = parts.reduce((s, p) => s + p.width, 0);
        assert.equal(sum + 2 * (parts.length - 1), BAR_WIDTH);
        assert.ok(parts.every((p) => p.width > 0));
      }
});

test("프로필 그림은 닉네임마다 같고, 파일이 모두 있어요", () => {
  assert.equal(birdAvatar("둥지새1234"), birdAvatar("둥지새1234"));
  const seen = new Set();
  for (let i = 1000; i < 1400; i++) seen.add(birdAvatar(`둥지새${i}`));
  assert.equal(seen.size, BIRD_COUNT);
  for (const src of seen)
    assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src);
});

test("시각은 서울 시간으로 적어요", () => {
  assert.equal(chatTime("2026-12-06T00:12:00Z"), "09:12");
  assert.equal(postTime("2026-12-01T15:05:00Z"), "12/02 00:05");
  const now = Date.parse("2026-12-06T00:00:00Z");
  assert.equal(leftLabel("2026-12-06T23:31:30Z", now), "23시간 31분");
  assert.equal(leftLabel("2026-12-06T00:05:00Z", now), "5분");
  assert.equal(leftLabel("2026-12-05T23:00:00Z", now), null);
});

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
  signalDots,
  voteBar,
  votePercent,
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

test("투표 비율은 더하면 100이고, 표가 없으면 비율이 없어요", () => {
  assert.equal(votePercent(0, 0), null);
  assert.deepEqual(votePercent(58, 42), { up: 58, down: 42 });
  assert.deepEqual(votePercent(1, 2), { up: 33, down: 67 });
  assert.deepEqual(votePercent(3, 0), { up: 100, down: 0 });
  for (let u = 0; u <= 30; u++)
    for (let d = 0; d <= 30; d++) {
      const p = votePercent(u, d);
      if (p) assert.equal(p.up + p.down, 100);
    }
});

test("투표 막대는 틈을 더해 늘 정한 폭이에요", () => {
  assert.deepEqual(voteBar(0, 60), { down: 0, up: 60 });
  assert.deepEqual(voteBar(100, 60), { down: 60, up: 0 });
  assert.deepEqual(voteBar(31, 60), { down: 18, up: 40 }); // 피그마 07 삼성전자 18 · 40
  for (let p = 1; p < 100; p++) {
    const b = voteBar(p, 60);
    assert.equal(b.down + b.up + 2, 60);
    assert.ok(b.down >= 1 && b.up >= 1);
  }
});

test("과거 신호 점은 5개까지 그리고 넘치면 표시해요", () => {
  assert.deepEqual(signalDots(0), { dots: 0, more: false });
  assert.deepEqual(signalDots(3), { dots: 3, more: false });
  assert.deepEqual(signalDots(9), { dots: 5, more: true });
});

test("08 카드의 작은 막대(36px · 틈 1px)도 칸과 틈을 더하면 36px이에요", () => {
  for (let d = 0; d <= 8; d++)
    for (let n = 0; n <= 8; n++)
      for (let u = 0; u <= 8; u++) {
        const parts = signalBar(d, n, u, 36, 1);
        if (parts.length === 0) continue;
        const sum = parts.reduce((s, p) => s + p.width, 0) + (parts.length - 1);
        assert.equal(sum, 36);
      }
});

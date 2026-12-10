// 05 · 06 화면 계산 시험. 돌리기: npm test (nest 폴더에서). 닉네임·시각은 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  BAR_WIDTH,
  AVATARS,
  FIXED_AVATARS,
  FREE_AVATARS,
  birdAvatar,
  chatTime,
  closeText,
  leftLabel,
  leftClock,
  parseNestId,
  postTime,
  agoLabel,
  signalBar,
  signalDots,
  similarLabel,
  voteBar,
  votePercent,
  widenedNotes,
} from "./room.ts";
import { isDemoHeld, sortByHolding } from "./demo-holdings.ts";

test("신호 막대 폭이 피그마 05의 줄과 같아요", () => {
  const w = (d, n, u) => signalBar(d, n, u).map((p) => p.width);
  assert.deepEqual(w(1, 2, 3), [13, 25, 38]); // 엔비디아
  assert.deepEqual(w(0, 4, 2), [52, 26]); // 삼성전자
  assert.deepEqual(w(2, 4, 0), [26, 52]); // SK하이닉스
  assert.deepEqual(w(1, 3, 2), [13, 38, 25]); // TSMC
  assert.deepEqual(w(0, 3, 3), [39, 39]); // 브로드컴
  assert.deepEqual(w(1, 4, 1), [13, 50, 13]); // AMD (피그마는 13 · 51 · 13에 둘째 틈 1px. 하락 · 상승 폭은 같아요)
  assert.deepEqual(w(1, 5, 0), [13, 65]); // 텍사스 인스트루먼츠
  assert.deepEqual(w(3, 2, 1), [38, 25, 13]); // 어플라이드
});

test("신호 막대는 하락과 상승 건수가 같으면 폭도 같아요", () => {
  for (const [W, g] of [
    [80, 2],
    [36, 1],
  ])
    for (let k = 1; k <= 12; k++)
      for (let n = 0; n <= 12; n++) {
        const parts = signalBar(k, n, k, W, g);
        const down = parts.find((p) => p.kind === "down").width;
        const up = parts.find((p) => p.kind === "up").width;
        assert.equal(down, up, `${W}px ${k}·${n}·${k}`);
      }
});

test("신호 막대는 하락 · 상승을 바꾸면 폭도 그대로 바뀌어요(한쪽으로 기울지 않아요)", () => {
  for (let d = 0; d <= 10; d++)
    for (let n = 0; n <= 10; n++)
      for (let u = 0; u <= 10; u++) {
        const a = signalBar(d, n, u);
        const b = signalBar(u, n, d);
        const width = (parts, kind) =>
          parts.find((p) => p.kind === kind)?.width ?? 0;
        assert.equal(width(a, "down"), width(b, "up"), `${d}·${n}·${u}`);
        assert.equal(width(a, "none"), width(b, "none"), `${d}·${n}·${u}`);
      }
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
  assert.equal(AVATARS.length, 30);
  assert.equal(new Set(AVATARS).size, 30);
  for (const src of AVATARS)
    assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src);
  // 풀 바탕 그림(bird-10~13)은 쓰지 않고 파일도 지웠어요
  for (const i of [10, 11, 12, 13]) {
    assert.ok(!AVATARS.includes(`/figma/06/bird-${i}.jpg`));
    assert.ok(!existsSync(new URL(`../public/figma/06/bird-${i}.jpg`, import.meta.url)));
  }
  const seen = new Set();
  for (let i = 1000; i < 1400; i++) {
    const name = `둥지새${i}`;
    if (!(name in FIXED_AVATARS)) seen.add(birdAvatar(name));
  }
  assert.equal(seen.size, FREE_AVATARS.length);
});

test("지금까지 온 사람들의 프로필 그림은 서로 겹치지 않고, 새 사람과도 겹치지 않아요", () => {
  // 옛 닉네임(DB 변경 27번 전)과 새 닉네임은 같은 사람이라 같은 그림이에요. 사람은 11명이에요.
  const fixed = [...new Set(Object.values(FIXED_AVATARS))];
  assert.equal(fixed.length, 11);
  assert.equal(FIXED_AVATARS["둥지새1050"], FIXED_AVATARS["느긋한거북이"]);
  for (const [name, src] of Object.entries(FIXED_AVATARS)) {
    assert.equal(birdAvatar(name), src);
    assert.ok(AVATARS.includes(src), src);
    assert.ok(!FREE_AVATARS.includes(src), src);
  }
  assert.equal(FREE_AVATARS.length + fixed.length, AVATARS.length);
});

test("시각은 서울 시간으로 적어요", () => {
  assert.equal(chatTime("2026-12-06T00:12:00Z"), "09:12");
  assert.equal(postTime("2026-12-01T15:05:00Z"), "12/02 00:05");
  const now = Date.parse("2026-12-06T00:00:00Z");
  assert.equal(leftLabel("2026-12-06T23:31:30Z", now), "23시간 31분");
  assert.equal(leftLabel("2026-12-06T00:05:00Z", now), "5분");
  assert.equal(leftLabel("2026-12-05T23:00:00Z", now), null);
  assert.equal(leftClock("2026-12-06T23:31:30Z", now), "23:31:30");
  assert.equal(leftClock("2026-12-06T00:05:09Z", now), "0:05:09");
  assert.equal(leftClock("2026-12-05T23:00:00Z", now), null);
});

test("투표 비율은 더하면 100이고, 표가 없으면 비율이 없어요", () => {
  assert.equal(votePercent(0, 0), null);
  assert.deepEqual(votePercent(58, 42), { up: 58, down: 42 });
  assert.deepEqual(votePercent(1, 2), { up: 33, down: 67 });
  assert.deepEqual(votePercent(3, 0), { up: 100, down: 0 });
  // 12.5 · 87.5처럼 반이 남으면 표가 많은 쪽이 받아요(오른다 쪽으로 늘 기울지 않게)
  assert.deepEqual(votePercent(1, 7), { up: 12, down: 88 });
  assert.deepEqual(votePercent(7, 1), { up: 88, down: 12 });
  for (let u = 0; u <= 30; u++)
    for (let d = 0; d <= 30; d++) {
      const p = votePercent(u, d);
      if (!p) continue;
      assert.equal(p.up + p.down, 100);
      const q = votePercent(d, u);
      assert.deepEqual([p.up, p.down], [q.down, q.up], `${u}·${d}`);
    }
});

test("투표 막대는 틈을 더해 늘 정한 폭이에요", () => {
  assert.deepEqual(voteBar(0, 60), { down: 0, up: 60 });
  assert.deepEqual(voteBar(100, 60), { down: 60, up: 0 });
  assert.deepEqual(voteBar(31, 60), { down: 18, up: 40 }); // 피그마 07 삼성전자 18 · 40
  assert.deepEqual(voteBar(50, 60), { down: 29, up: 29 });
  for (let p = 1; p < 100; p++) {
    const b = voteBar(p, 60);
    assert.equal(b.down + b.up + 2, 60);
    assert.ok(b.down >= 1 && b.up >= 1);
    const m = voteBar(100 - p, 60);
    assert.deepEqual([b.down, b.up], [m.up, m.down], `${p}%`);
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
        // 하락 = 상승이고 무반응이 없으면 35px을 반씩 나눌 수 없어 남는 1px은 틈에 둬요.
        const tie = d === u && d > 0 && n === 0;
        assert.equal(sum, tie ? 35 : 36, `${d}·${n}·${u}`);
        assert.ok(parts.every((p) => p.width > 0));
      }
});

test("둥지 주소 번호는 1부터의 숫자만 받아요", () => {
  assert.equal(parseNestId("1"), 1);
  assert.equal(parseNestId("12"), 12);
  for (const bad of ["0", "-1", "1e3", "0x1A", "01", " 1", "1.5", "", "abc"])
    assert.equal(parseNestId(bad), null, bad);
  assert.equal(parseNestId("9007199254740992"), null); // 안전한 정수보다 커요
  assert.equal(parseNestId("99999999999999999"), null);
});

test("넓혀 찾은 섹터는 단계마다 실제 뜻으로 밝혀요", () => {
  assert.deepEqual(
    widenedNotes(
      [
        { name: "반도체", matchLevel: 0 },
        { name: "AI", matchLevel: 3 },
        { name: "콘텐츠", matchLevel: 3 },
        { name: "2차전지", matchLevel: 1 },
        { name: "조선", matchLevel: 2 },
        { name: "비철금속", matchLevel: null },
      ],
      5,
    ),
    [
      "2차전지: 단계를 넓혀 찾음",
      "조선: 단계·인물을 넓혀 찾음",
      "AI · 콘텐츠: 섹터·방향만 같은 발언으로 넓혀 찾음",
      "비철금속: 근거 부족(비슷한 발언 5건 미만)이라 종목을 빼요",
    ],
  );
  assert.deepEqual(widenedNotes([{ name: "반도체", matchLevel: 0 }], 5), []);
  assert.equal(similarLabel(0), "같은 유형 발언");
  assert.equal(similarLabel(3), "비슷한 발언");
});

test("보유 정렬(시연용)은 보유 종목을 위로 올리고 나머지 순서는 그대로예요", () => {
  const rows = ["엔비디아", "SK하이닉스", "한미반도체", "삼성전자"].map((name) => ({
    name,
  }));
  const names = (sort) => sortByHolding(rows, sort).map((r) => r.name);
  assert.deepEqual(names("cap"), ["엔비디아", "SK하이닉스", "한미반도체", "삼성전자"]);
  assert.deepEqual(names("qty"), ["삼성전자", "SK하이닉스", "엔비디아", "한미반도체"]);
  assert.deepEqual(names("amount"), ["삼성전자", "SK하이닉스", "엔비디아", "한미반도체"]);
  assert.ok(isDemoHeld("삼성전자") && !isDemoHeld("엔비디아"));
});

test("agoLabel: 열린 둥지 게시물의 '몇 전' 시각", () => {
  const at = "2026-12-10T00:00:00Z";
  const t = new Date(at).getTime();
  assert.equal(agoLabel(at, t + 30_000), "방금 전");
  assert.equal(agoLabel(at, t - 5_000), "방금 전");
  assert.equal(agoLabel(at, t + 60_000), "1분 전");
  assert.equal(agoLabel(at, t + 59 * 60_000), "59분 전");
  assert.equal(agoLabel(at, t + 60 * 60_000), "1시간 전");
  assert.equal(agoLabel(at, t + (5 * 60 + 59) * 60_000), "5시간 전");
  assert.equal(agoLabel(at, t + 24 * 3600_000), "1일 전");
});

test("종목방 칸 종가: 국내는 원, 해외는 달러 값 그대로예요", () => {
  // 값은 지어낸 숫자예요(실제 시세 아님)
  assert.equal(closeText(205500, true), "205,500원");
  assert.equal(closeText(1234000, true), "1,234,000원");
  assert.equal(closeText(987, true), "987원");
  // 해외: 둘째 자리까지 0으로 채우고, DB에 있는 넷째 자리까지는 그대로
  assert.equal(closeText(123.45, false), "$123.45");
  assert.equal(closeText(87.5, false), "$87.50");
  assert.equal(closeText(250, false), "$250.00");
  assert.equal(closeText(9.875, false), "$9.875");
  assert.equal(closeText(0.0345, false), "$0.0345");
  assert.equal(closeText(1234.56, false), "$1,234.56");
  // 해외 값에는 '원'을 붙이지 않아요
  assert.ok(!closeText(123.45, false).includes("원"));
});

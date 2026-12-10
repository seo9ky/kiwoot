// 새 둥지 알림창 규칙 시험. 돌리기: npm test (nest 폴더에서)
// 시각과 둥지는 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { alertBanner, alertCandidates, alertHiddenOn, settleAlerts } from "./nest-alert.ts";

const now = new Date("2026-12-10T07:00:00Z");
const open = (id, title = `둥지 ${id}`) => ({ id, title, closesAt: "2026-12-11T07:00:00Z", closedAt: null });
const closed = (id) => ({ id, title: `둥지 ${id}`, closesAt: "2026-12-09T07:00:00Z", closedAt: "2026-12-09T07:00:00Z" });

test("처음 읽은 둥지는 기준으로만 두고 알리지 않아요", () => {
  const rows = [open(1), open(2), closed(3)];
  assert.deepEqual(alertCandidates(null, rows, now), []);
  const { known, fresh } = settleAlerts(null, rows, new Set([1, 2]), now);
  assert.deepEqual([...known].sort(), [1, 2, 3]);
  assert.deepEqual(fresh, []);
});

test("새로 열린 둥지는 종목 줄이 생긴 뒤에 한 번만 알려요", () => {
  const known = new Set([1, 2]);
  const rows = [open(5), open(1), open(2)];
  assert.deepEqual(alertCandidates(known, rows, now).map((n) => n.id), [5]);

  // 아직 종목 줄이 없으면 기다려요
  const wait = settleAlerts(known, rows, new Set(), now);
  assert.deepEqual(wait.fresh, []);
  assert.equal(wait.known.has(5), false);

  // 생기면 알리고 기준에 넣어요
  const go = settleAlerts(wait.known, rows, new Set([5]), now);
  assert.deepEqual(go.fresh.map((n) => n.id), [5]);
  assert.equal(go.known.has(5), true);

  // 다음에는 다시 알리지 않아요
  assert.deepEqual(alertCandidates(go.known, rows, now), []);
  assert.deepEqual(settleAlerts(go.known, rows, new Set([5]), now).fresh, []);
});

test("닫힌 새 둥지(24시간 지남 · 운영자가 닫음)는 알리지 않아요", () => {
  const known = new Set([1]);
  const late = { id: 7, title: "둥지 7", closesAt: "2026-12-10T06:00:00Z", closedAt: null };
  const rows = [closed(6), late, open(1)];
  assert.deepEqual(alertCandidates(known, rows, now), []);
  const { known: next, fresh } = settleAlerts(known, rows, new Set([6, 7]), now);
  assert.deepEqual(fresh, []);
  assert.equal(next.has(6) && next.has(7), true);
});

test("알림창 글: 하나면 그 둥지로, 여럿이면 커뮤니티 탭으로 가요", () => {
  assert.equal(alertBanner([]), null);
  assert.deepEqual(alertBanner([open(5, "반도체 수출 지원")]), {
    heading: "새 둥지가 열렸어요",
    body: "반도체 수출 지원",
    href: "/nest/5",
  });
  assert.deepEqual(alertBanner([open(8, "가"), open(9), open(10)]), {
    heading: "새 둥지 3개가 열렸어요",
    body: "가 외 2개",
    href: "/community",
  });
  assert.equal(alertBanner([open(4, "  ")]).body, "새 둥지");
});

test("운영자 화면과 02 로딩에서는 알림창을 띄우지 않아요", () => {
  assert.equal(alertHiddenOn("/operator"), true);
  assert.equal(alertHiddenOn("/heroes/loading"), true);
  assert.equal(alertHiddenOn("/community"), false);
  assert.equal(alertHiddenOn("/nest/5"), false);
  assert.equal(alertHiddenOn("/"), false);
});

// 채팅 목록 합치기 시험. 돌리기: npm test (nest 폴더에서)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  afterIdAt,
  applyLineEvent,
  applyLineEvents,
  mergeServerPage,
  placeNotes,
  trimLines,
} from "./chat-lines.ts";

const line = (
  id,
  state = "shown",
  at = `2026-12-06T00:00:${String(id).padStart(2, "0")}Z`,
) => ({
  id,
  nickname: state === "hidden" ? null : `새${id}`,
  shownBody: state === "hidden" ? null : `글${id}`,
  state,
  createdAt: at,
});

test("새 글은 번호 순서로 한 번만 들어가요", () => {
  let lines = [line(1), line(3)];
  lines = applyLineEvent(lines, { type: "message", line: line(2) });
  lines = applyLineEvent(lines, { type: "message", line: line(3) });
  assert.deepEqual(
    lines.map((l) => l.id),
    [1, 2, 3],
  );
});

test("가리기는 닉네임·글을 비워요", () => {
  const lines = applyLineEvent([line(1)], { type: "hide", id: 1 });
  assert.equal(lines[0].state, "hidden");
  assert.equal(lines[0].nickname, null);
  assert.equal(lines[0].shownBody, null);
  const same = [line(1)];
  assert.equal(applyLineEvent(same, { type: "hide", id: 9 }), same);
});

test("되돌린 글이 목록에 없으면 넣어요(불러온 범위 밖이면 빼요)", () => {
  const lines = applyLineEvent([line(1), line(5)], {
    type: "restore",
    line: line(3),
  });
  assert.deepEqual(
    lines.map((l) => l.id),
    [1, 3, 5],
  );
  const outside = applyLineEvent(
    [line(5)],
    { type: "restore", line: line(2) },
    5,
  );
  assert.deepEqual(
    outside.map((l) => l.id),
    [5],
  );
});

test("다시 읽은 서버 줄이 이기고, 그동안 온 알림을 다시 적용해요", () => {
  const local = [line(1), line(2)]; // 2번은 화면에선 아직 보임
  const page = [line(2, "hidden"), line(3)]; // 서버: 2번은 가려짐, 3번 새 글
  let merged = mergeServerPage(local, page);
  assert.equal(merged.find((l) => l.id === 2).state, "hidden");
  // 읽는 동안 온 알림: 4번 새 글, 3번 가리기
  merged = applyLineEvents(merged, [
    { type: "message", line: line(4) },
    { type: "hide", id: 3 },
  ]);
  assert.deepEqual(
    merged.map((l) => [l.id, l.state]),
    [
      [1, "shown"],
      [2, "hidden"],
      [3, "hidden"],
      [4, "shown"],
    ],
  );
});

test("최근 줄만 남겨요", () => {
  const lines = [1, 2, 3, 4, 5].map((i) => line(i));
  assert.deepEqual(
    trimLines(lines, 3).lines.map((l) => l.id),
    [3, 4, 5],
  );
  assert.equal(trimLines(lines, 3).trimmed, true);
  assert.equal(trimLines(lines, 9).trimmed, false);
});

test("안내 줄은 그 시각까지 온 채팅 뒤에 와요", () => {
  const lines = [line(1), line(2), line(5)];
  assert.equal(afterIdAt(lines, "2026-12-06T00:00:03Z"), 2);
  assert.equal(afterIdAt(lines, "2026-12-05T00:00:00Z"), 0);
  const items = placeNotes(lines, [
    { key: "a", afterId: 2 },
    { key: "b", afterId: 0 },
    { key: "c", afterId: 9 },
    { key: "d", afterId: 3 },
  ]);
  assert.deepEqual(
    items.map((x) => (x.kind === "line" ? x.line.id : x.note.key)),
    ["b", 1, 2, "a", "d", 5, "c"],
  );
});

test("고친 글은 그 자리에서 바뀌고, 목록에 없으면 넣지 않아요", () => {
  const edited = {
    ...line(2),
    shownBody: "고친 글",
    editedAt: "2026-12-07T00:00:00Z",
  };
  let lines = applyLineEvent([line(1), line(2)], {
    type: "edit",
    line: edited,
  });
  assert.equal(lines[1].shownBody, "고친 글");
  assert.equal(lines[1].editedAt, "2026-12-07T00:00:00Z");
  const same = [line(1)];
  assert.equal(applyLineEvent(same, { type: "edit", line: edited }), same);
});

test("지운 글은 흔적만 남고, 늦게 온 고침으로 되살아나지 않아요", () => {
  let lines = applyLineEvent([line(1), line(2)], { type: "delete", id: 2 });
  assert.equal(lines.length, 2);
  assert.equal(lines[1].deleted, true);
  assert.equal(lines[1].shownBody, null);
  const again = applyLineEvent(lines, { type: "delete", id: 2 });
  assert.equal(again, lines);
  lines = applyLineEvent(lines, {
    type: "edit",
    line: {
      ...line(2),
      shownBody: "고친 글",
      editedAt: "2026-12-07T00:00:00Z",
    },
  });
  assert.equal(lines[1].deleted, true);
  assert.equal(lines[1].shownBody, null);
});

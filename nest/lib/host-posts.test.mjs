// 04 토론 카드의 좋아요 · 스크랩 · 내 댓글 기록 시험. 돌리기: npm test (nest 폴더에서). 제목 · 닉네임 · 글 · 시각은 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { localActivities, markPost, parseHostPosts, parseScrapTimes, scrappedPosts } from "./host-posts.ts";

const POST = { title: "시험 글", author: "시험새", tag: "#시험" };

test("좋아요 · 스크랩 · 댓글을 남기고, 다 풀면 글이 사라져요", () => {
  let p = markPost({}, POST, { liked: true }, "2026-12-09T01:00:00Z");
  p = markPost(p, POST, { scrapped: true }, "2026-12-09T02:00:00Z");
  p = markPost(p, POST, { comment: "  잘 봤어요  " }, "2026-12-09T03:00:00Z");
  assert.equal(p["시험 글"].liked, "2026-12-09T01:00:00Z");
  assert.deepEqual(p["시험 글"].comments, [{ text: "잘 봤어요", at: "2026-12-09T03:00:00Z" }]);
  // 저장했다가 다시 읽어도 같아요
  assert.deepEqual(parseHostPosts(JSON.stringify(p)), p);
  const only = markPost(markPost({}, POST, { liked: true }, "a"), POST, { liked: false }, "b");
  assert.deepEqual(only, {});
});

test("빈 댓글은 더하지 않고, 200자까지만 남겨요", () => {
  assert.deepEqual(markPost({}, POST, { comment: "   " }, "a"), {});
  const p = markPost({}, POST, { comment: "가".repeat(300) }, "a");
  assert.equal(p["시험 글"].comments[0].text.length, 200);
});

test("이상한 값은 빈 기록으로 읽어요", () => {
  assert.deepEqual(parseHostPosts(null), {});
  assert.deepEqual(parseHostPosts("{깨진"), {});
  assert.deepEqual(parseHostPosts("[1,2]"), {});
  assert.deepEqual(parseScrapTimes("x"), {});
  assert.deepEqual(parseScrapTimes('{"3":"2026-12-09T00:00:00Z","4":5}'), { 3: "2026-12-09T00:00:00Z" });
});

test("최근활동 줄은 새것부터, 시각을 모르는 둥지 스크랩은 맨 아래예요", () => {
  let p = markPost({}, POST, { liked: true }, "2026-12-09T01:00:00Z");
  p = markPost(p, POST, { comment: "첫 글" }, "2026-12-09T03:00:00Z");
  const list = localActivities(p, [
    { id: 7, title: "시험 둥지", at: "2026-12-09T02:00:00Z" },
    { id: 8, title: null, at: null },
  ]);
  assert.deepEqual(list.map((a) => `${a.kind}:${a.title}`), ["comment:시험 글", "scrap:시험 둥지", "like:시험 글", "scrap:키웃키웃 둥지"]);
  assert.equal(list[1].href, "/nest/7");
});

test("투자정보 탭은 스크랩한 글만 보여요", () => {
  let p = markPost({}, POST, { liked: true }, "a");
  assert.deepEqual(scrappedPosts(p), []);
  p = markPost(p, POST, { scrapped: true }, "2026-12-09T02:00:00Z");
  assert.deepEqual(scrappedPosts(p), [{ title: "시험 글", author: "시험새", tag: "#시험", at: "2026-12-09T02:00:00Z" }]);
});

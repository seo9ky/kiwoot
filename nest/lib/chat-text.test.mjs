// 채팅 시트 글 만들기 시험. 돌리기: npm test (nest 폴더에서)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clockLeft,
  freezeLineText,
  freezeReasonText,
  isBlankChat,
  sanctionLineText,
  sanctionNoteText,
  wordsLeft,
} from "./chat-text.ts";

test("보이지 않는 글자만 있는 글은 빈 글이에요", () => {
  for (const t of [
    "",
    "   ",
    "​‌‍",
    "ㅤㅤ",
    "ﾠ",
    "ᅟᅠ",
    "⠀⠀",
    "　 ⁠﻿­",
    "‮⁦",
    "️",
    "\n\t ",
  ]) {
    assert.equal(isBlankChat(t), true, JSON.stringify(t));
  }
  for (const t of ["가", " a ", "ㅤ가", "x²", "①", "ㆍ", "👍", "​!"]) {
    assert.equal(isBlankChat(t), false, JSON.stringify(t));
  }
});

test("얼림 조건을 사람이 읽는 말로", () => {
  assert.equal(
    freezeReasonText(["speed_3x", "hidden_15pct"]),
    "채팅이 갑자기 빨라졌어요 · 가린 채팅이 많아요",
  );
  assert.equal(freezeReasonText(["운영자"]), "운영자가 얼렸어요");
  assert.equal(
    freezeReasonText(["모름", "reports_5", "reports_5"]),
    "신고가 몰렸어요",
  );
  assert.equal(freezeReasonText([]), null);
  assert.equal(freezeReasonText(undefined), null);
});

test("키무새 줄 문장(분은 알림이 준 값)", () => {
  assert.equal(
    freezeLineText(1, false),
    "채팅이 과열돼서 채팅창을 1분 동안 얼릴게요",
  );
  assert.equal(freezeLineText(2, true), "운영자가 채팅창을 2분 동안 얼렸어요");
  assert.equal(
    freezeLineText(null, false),
    "채팅이 과열돼서 채팅창을 잠시 얼릴게요",
  );
  assert.equal(
    sanctionLineText("mute", 5),
    "규칙을 어긴 1명의 채팅을 5분 동안 금지시켰어요",
  );
  assert.equal(
    sanctionLineText("stop", null),
    "경고가 쌓인 1명의 채팅을 정지시켰어요",
  );
});

test("다시 그린 남의 조치 줄에 걸린 구분을 붙여요", () => {
  assert.equal(
    sanctionNoteText("mute", 10, ["리딩·외부 유도"]),
    "규칙을 어긴 1명의 채팅을 10분 동안 금지시켰어요 · 리딩·외부 유도",
  );
  assert.equal(
    sanctionNoteText("stop", null, ["신고 누적"]),
    "경고가 쌓인 1명의 채팅을 정지시켰어요 · 신고 누적",
  );
  assert.equal(
    sanctionNoteText("mute", 5, ["개인정보", "도배"]),
    "규칙을 어긴 1명의 채팅을 5분 동안 금지시켰어요 · 개인정보, 도배",
  );
  assert.equal(sanctionNoteText("mute", 5, []), sanctionLineText("mute", 5));
});

test("남은 시간 글", () => {
  assert.equal(clockLeft(221_000), "3:41");
  assert.equal(clockLeft(42_000), "0:42");
  assert.equal(clockLeft(41_100), "0:42"); // 올려서 0초가 되기 전에 끝나지 않게
  assert.equal(clockLeft(-5), "0:00");
  assert.equal(wordsLeft(221_000), "3분 41초");
  assert.equal(wordsLeft(42_000), "42초");
});

// 채팅 시트가 쓰는 글 만들기(문구는 가안). 서버 함수(chat-actions)와 화면이 같이 써요.
// 순수 함수만 둬요(시험: chat-text.test.mjs). 숫자는 DB나 알림이 준 값만 넣어요.

// 보이지 않는 글자: 띄어쓰기·제어 문자·서식 문자(폭 없는 공백 등)·한글 채움 문자·점자 빈칸·이체 선택자.
// 이것만 있는 글은 빈 글로 봐요(화면에 아무것도 안 보이는 채팅이 되지 않게).
const BLANK = new RegExp(
  "^[\\s\\p{Cc}\\p{Cf}\\p{Z}\\u115F\\u1160\\u3164\\uFFA0\\u2800\\u034F\\u17B4\\u17B5\\u180B-\\u180F\\uFE00-\\uFE0F\\u{E0100}-\\u{E01EF}]*$",
  "u",
);

export function isBlankChat(text: string): boolean {
  return BLANK.test(text);
}

// 채팅창 얼리기 조건(DB check_auto_freeze의 이름) → 사람이 읽는 말
export const FREEZE_REASON_TEXT: Record<string, string> = {
  speed_3x: "채팅이 갑자기 빨라졌어요",
  hidden_15pct: "가린 채팅이 많아요",
  same_text_20pct: "같은 글이 되풀이돼요",
  reports_5: "신고가 몰렸어요",
  운영자: "운영자가 얼렸어요",
};

export function freezeReasonText(
  reasons: readonly string[] | null | undefined,
): string | null {
  const texts = [
    ...new Set(
      (reasons ?? [])
        .map((r) => FREEZE_REASON_TEXT[r])
        .filter((t): t is string => Boolean(t)),
    ),
  ];
  return texts.length ? texts.join(" · ") : null;
}

// 목록 안 키무새 줄(피그마 06 '키무새 안내 · 얼리기 · 채팅 금지 · 채팅 정지')
export function freezeLineText(
  minutes: number | null | undefined,
  byOperator: boolean,
): string {
  const span = minutes ? `${minutes}분 동안` : "잠시";
  return byOperator
    ? `운영자가 채팅창을 ${span} 얼렸어요`
    : `채팅이 과열돼서 채팅창을 ${span} 얼릴게요`;
}

export function sanctionLineText(
  kind: "mute" | "stop",
  minutes: number | null | undefined,
): string {
  if (kind === "stop") return "경고가 쌓인 1명의 채팅을 정지시켰어요";
  return minutes
    ? `규칙을 어긴 1명의 채팅을 ${minutes}분 동안 금지시켰어요`
    : "규칙을 어긴 1명의 채팅을 금지시켰어요";
}

// 다시 그린 남의 조치 줄(nest_sanction_notes, DB 변경 36번): 문장 틀 뒤에 걸린 구분을 붙여요(가안).
// 예: '규칙을 어긴 1명의 채팅을 10분 동안 금지시켰어요 · 리딩·외부 유도'. 구분은 '이유 보기'와 같은 이름이에요.
export function sanctionNoteText(
  kind: "mute" | "stop",
  minutes: number | null | undefined,
  reasons: readonly string[],
): string {
  const base = sanctionLineText(kind, minutes);
  return reasons.length ? `${base} · ${reasons.join(", ")}` : base;
}

// 남은 시간. 카드 머리는 "3:41", 입력창은 "3분 41초"
export function clockLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function wordsLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}분 ${s % 60}초` : `${s}초`;
}

// 이의제기 사유(06-4). DB send_appeal()의 p_reason과 같은 값이에요.
export const APPEAL_REASONS = [
  { value: "not_violation", text: "규칙을 어긴 글이 아니에요" },
  { value: "context", text: "앞뒤 대화를 보면 뜻이 달라요" },
  { value: "other", text: "기타" },
] as const;
export type AppealReason = (typeof APPEAL_REASONS)[number]["value"];
export const APPEAL_NOTE_MAX = 200;

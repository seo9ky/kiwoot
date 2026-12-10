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
  reports_5m: "신고가 몰렸어요",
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

// 슬로우 모드(노션 5절 과열 첫 단계): 한 사람이 N초에 한 글만 보내요.
export function slowLineText(seconds: number | null | undefined): string {
  return seconds
    ? `채팅이 과열돼서 슬로우 모드를 켰어요 · ${seconds}초에 한 번 보낼 수 있어요`
    : "채팅이 과열돼서 슬로우 모드를 켰어요";
}

// 조치 종류(DB sanctions.kind, 노션 4절 단계). 화면 이름은 루트 CLAUDE.md 4절의 이름을 따라요.
//   mute 그 둥지 채팅 금지(분) · stop 그 둥지 닫힐 때까지 채팅 정지 · week 모든 둥지 7일 채팅 금지
//   suspend 임시 이용 정지(운영자 검토 전까지) · ban 영구 이용 정지
export type SanctionKind = "mute" | "stop" | "week" | "suspend" | "ban";
export const SANCTION_KINDS: readonly SanctionKind[] = [
  "mute",
  "stop",
  "week",
  "suspend",
  "ban",
];
export const SANCTION_NAME: Record<SanctionKind, string> = {
  mute: "채팅 금지",
  stop: "채팅 정지",
  week: "7일 채팅 금지",
  suspend: "임시 이용 정지",
  ban: "영구 이용 정지",
};

export function toSanctionKind(value: unknown): SanctionKind {
  return SANCTION_KINDS.includes(value as SanctionKind)
    ? (value as SanctionKind)
    : "mute";
}

// 모든 둥지에 걸리는 조치인지(7일 금지 · 임시 · 영구 정지)
export function isGlobalSanction(kind: SanctionKind): boolean {
  return kind === "week" || kind === "suspend" || kind === "ban";
}

// 이 둥지의 입력창을 막는 조치인지: 모든 둥지 조치이거나, 이 둥지에서 받은 채팅 금지 · 정지.
export function sanctionApplies(
  s: { kind: SanctionKind; nestId: number },
  nestId: number,
): boolean {
  return isGlobalSanction(s.kind) || s.nestId === nestId;
}

// 키무새 안내 줄의 모양(얼굴 · 태그). 모든 둥지 조치는 채팅 정지 모양을 써요.
export function sanctionNoteKind(kind: SanctionKind): "mute" | "stop" {
  return kind === "mute" ? "mute" : "stop";
}

export function sanctionLineText(
  kind: SanctionKind,
  minutes: number | null | undefined,
): string {
  if (kind === "stop")
    return "규칙을 어긴 1명의 채팅을 이 둥지가 닫힐 때까지 정지시켰어요";
  if (kind === "week")
    return "규칙을 어긴 1명의 채팅을 모든 둥지에서 7일 동안 금지시켰어요";
  if (kind === "suspend")
    return "1명의 이용을 정지시켰어요 · 운영자가 확인하고 있어요";
  if (kind === "ban") return "1명의 이용을 영구 정지시켰어요";
  return minutes
    ? `규칙을 어긴 1명의 채팅을 ${minutes}분 동안 금지시켰어요`
    : "규칙을 어긴 1명의 채팅을 금지시켰어요";
}

// 첫 위반의 경고 사유 안내(노션 4절 1회: 가림 + 경고). 보낸 본인에게만 보여요(가안).
export function warningText(reason: string | null | undefined): string {
  const why = reason ? `${reason} 때문에 ` : "";
  return `${why}채팅을 가렸어요. 첫 경고예요. 90일 안에 다시 어기면 이 둥지에서 채팅이 10분 동안 금지돼요.`;
}

// 다시 그린 남의 조치 줄(nest_sanction_notes, DB 변경 36번): 문장 틀 뒤에 걸린 구분을 붙여요(가안).
// 예: '규칙을 어긴 1명의 채팅을 10분 동안 금지시켰어요 · 리딩·외부 유도'. 구분은 '이유 보기'와 같은 이름이에요.
export function sanctionNoteText(
  kind: SanctionKind,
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

// 둥지 지킴이 0단계(표기 변형 풀기)와 1단계(규칙). 노션 개발 페이지 8절·17절.
// 이 파일은 순수 함수만 둬요(서버·시험 어디서나 돌아요). 채팅 원문을 밖으로 보내지 않아요.
//
// 가안이에요. 규칙 목록과 벌점은 둥지 지킴이(팀원1)·석이가 고쳐요.
// - 벌점: 가벼움 1 · 보통 3 · 무거움 5 (12/5 가안)
// - 처리: 일부 가림(partly_masked) · 가린 채팅(hidden) · 전송 차단(blocked)

import type { ChatState } from "../chat-types";

export type RuleHit = {
  rule: string;
  state: Exclude<ChatState, "shown">;
  points: 1 | 3 | 5;
  reason: string;
};

export type RuleResult = {
  state: ChatState;
  shownBody: string | null; // 가린 뒤 보이는 글
  hits: RuleHit[];
  points: number; // 이번 글의 벌점(가장 무거운 것 하나)
  reason: string | null;
};

const STATE_ORDER: Record<ChatState, number> = {
  shown: 0,
  partly_masked: 1,
  hidden: 2,
  blocked: 3,
};
const MASK = "●●●";

// 0단계: 표기 변형 풀기. 전각·호환 문자 정리(NFKC), 보이지 않는 문자 빼기.
export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "");
}

// 비교용: 띄어쓰기와 기호를 모두 뺀 모양(예: '오 픈 채 팅' → '오픈채팅')
function compact(text: string): string {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}_]/gu, "");
}

type MaskRule = {
  rule: string;
  pattern: RegExp;
  state: RuleHit["state"];
  points: RuleHit["points"];
  reason: string;
};
type WordRule = {
  rule: string;
  words: string[];
  state: RuleHit["state"];
  points: RuleHit["points"];
  reason: string;
};

// 글 일부를 가리는 규칙: 걸린 곳만 ●●●로 바꿔요.
const MASK_RULES: MaskRule[] = [
  {
    rule: "personal_id_number",
    pattern: /\d{6}\s*[-.]?\s*[1-4]\d{6}/g,
    state: "blocked",
    points: 5,
    reason: "개인 식별 번호 형식",
  },
  {
    rule: "phone_number",
    pattern: /01[016-9]\s*[-.]?\s*\d{3,4}\s*[-.]?\s*\d{4}/g,
    state: "partly_masked",
    points: 1,
    reason: "전화번호 형식",
  },
];

// 글 전체를 가리는 규칙
const LINK_PATTERN =
  /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|net|kr|io|me|ly|gg)\b(\/\S*)?/i;

const WORD_RULES: WordRule[] = [
  {
    rule: "outside_room",
    words: [
      "오픈채팅",
      "오픈톡",
      "단톡방",
      "리딩방",
      "텔레그램",
      "카톡방",
      "카톡으로",
      "디엠주세요",
      "dm주세요",
    ],
    state: "hidden",
    points: 3,
    reason: "다른 방으로 이끄는 글",
  },
  {
    rule: "guaranteed_profit",
    words: [
      "수익보장",
      "원금보장",
      "손실없는",
      "무조건수익",
      "무조건오른",
      "100수익",
    ],
    state: "hidden",
    points: 3,
    reason: "수익을 장담하는 글",
  },
];

export function applyRules(raw: string): RuleResult {
  const text = normalize(raw).trim();
  const hits: RuleHit[] = [];
  let masked = text;

  for (const r of MASK_RULES) {
    if (r.pattern.test(masked)) {
      hits.push({
        rule: r.rule,
        state: r.state,
        points: r.points,
        reason: r.reason,
      });
      masked = masked.replace(r.pattern, MASK);
    }
    r.pattern.lastIndex = 0;
  }

  if (LINK_PATTERN.test(text)) {
    hits.push({
      rule: "external_link",
      state: "hidden",
      points: 3,
      reason: "바깥 주소",
    });
  }

  const flat = compact(text);
  for (const r of WORD_RULES) {
    if (r.words.some((w) => flat.includes(w))) {
      hits.push({
        rule: r.rule,
        state: r.state,
        points: r.points,
        reason: r.reason,
      });
    }
  }

  if (hits.length === 0) {
    return { state: "shown", shownBody: text, hits, points: 0, reason: null };
  }

  // 가장 무거운 것: 처리 단계가 높은 것, 같으면 벌점이 큰 것
  const worst = hits.reduce((a, b) => {
    const diff = STATE_ORDER[b.state] - STATE_ORDER[a.state];
    return diff > 0 || (diff === 0 && b.points > a.points) ? b : a;
  });
  const state = worst.state;
  return {
    state,
    shownBody: state === "partly_masked" ? masked : null,
    hits,
    points: Math.max(...hits.map((h) => h.points)),
    reason: worst.reason,
  };
}

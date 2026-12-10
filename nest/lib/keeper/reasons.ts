// 둥지 지킴이가 가린 까닭을 사람이 읽는 말로 바꿔요.
// DB의 chat_messages.rule_hits에는 규칙 이름(예: outside_room)과 모델 구분(예: model:rumor)이 들어 있어요.
// 원문은 쓰지 않아요. 구분 이름만 돌려줘요.
// 타입만 가져와요(node 시험이 확장자 없는 경로를 못 읽어서). 구분의 화면 이름은 rules.ts의 CATEGORY_TEXT.
import type { RuleCategory } from "./rules";

// 규칙 이름 → 구분. rules.ts에 규칙을 더하면 여기에도 더해요(rules.test.mjs가 빠진 것을 잡아요).
export const RULE_CATEGORY: Record<string, RuleCategory> = {
  personal_id_number: "personal_info",
  card_number: "personal_info",
  phone_number: "personal_info",
  phone_number_spelled: "personal_info",
  email: "personal_info",
  account_number: "personal_info",
  account_like: "personal_info",
  messenger_link: "solicit",
  link: "solicit",
  // external_link · short_link는 12/10 낮까지 쓰던 규칙이에요. 그때 가린 채팅의 '이유 보기'를 위해 남겨요.
  external_link: "solicit",
  short_link: "solicit",
  outside_room: "solicit",
  illegal_ad: "solicit",
  impersonation: "solicit",
  guaranteed_profit: "investment_advice",
  fraud_guarantee: "investment_advice",
  incite: "incite",
  insider_claim: "rumor",
  hate_speech: "abuse",
  profanity: "abuse",
  profanity_election: "abuse",
  abuse_user: "abuse",
  abuse_group: "abuse",
  sexual_insult: "abuse",
  violent_threat: "abuse",
  meaningless_repeat: "flood",
  repeat_post: "flood",
};

// 모델의 구분(solicit·rumor·incite·abuse)은 규칙의 구분 이름과 같아요.
const MODEL_LABELS: RuleCategory[] = ["solicit", "rumor", "incite", "abuse"];

export type HitSource = "rule" | "model";

export type HitCategory = { category: RuleCategory; source: HitSource };

export function categoriesFromHits(hits: readonly string[]): HitCategory[] {
  const out: HitCategory[] = [];
  const seen = new Set<string>();
  for (const hit of hits) {
    let item: HitCategory | null = null;
    if (hit.startsWith("model:")) {
      const label = hit.slice("model:".length) as RuleCategory;
      if (MODEL_LABELS.includes(label))
        item = { category: label, source: "model" };
    } else if (RULE_CATEGORY[hit]) {
      item = { category: RULE_CATEGORY[hit], source: "rule" };
    }
    if (item && !seen.has(item.category)) {
      seen.add(item.category);
      out.push(item);
    }
  }
  return out;
}

// 남이 받은 조치 안내 줄에 붙일 구분 이름(nest_sanction_notes, DB 변경 36번. 가안).
// 신고가 쌓여 받은 조치는 '신고 누적', 아니면 조치를 부른 채팅의 걸린 규칙을 '이유 보기'와 같은 구분 이름으로 바꿔요.
// 구분의 화면 이름(rules.ts의 CATEGORY_TEXT)은 부르는 쪽이 넘겨요(이 파일은 rules.ts의 타입만 가져와서).
export const BY_REPORTS_TEXT = "신고 누적";

export function sanctionReasonTexts(
  hits: readonly string[],
  byReports: boolean,
  categoryText: Record<RuleCategory, string>,
): string[] {
  if (byReports) return [BY_REPORTS_TEXT];
  return categoriesFromHits(hits).map((c) => categoryText[c.category]);
}

// 운영자가 신고를 보고 가린 글: DB review_reported_chat()이 'operator:report'를 남겨요.
// 'operator:'로 시작하는 표시는 모두 '운영자 확인'으로 읽어요(모델 판정으로 보이지 않게).
export const OPERATOR_TEXT = "운영자 확인";

export function reviewedByOperator(hits: readonly string[]): boolean {
  return hits.some((h) => h.startsWith("operator:"));
}

// ── 운영자 '판정 현황' ──────────────────────────────────────────
// DB에서 읽은 채팅 줄(원문 없이 상태·걸린 규칙·판정 시간만)을 세요.

export type JudgedRow = {
  state: "shown" | "partly_masked" | "hidden" | "blocked";
  rule_hits: string[] | null;
  judge_ms: number | null;
};

export type JudgeSummary = {
  total: number;
  states: Record<JudgedRow["state"], number>;
  categories: { category: RuleCategory; rule: number; model: number }[];
  judged: number; // 모델 판정이 온 글
  late: number; // 판정이 lateMs보다 늦은 글
  operator: number; // 운영자가 신고를 확인하고 가린 글
  p50: number | null;
  p95: number | null;
};

export function summarizeJudgements(
  rows: readonly JudgedRow[],
  lateMs = 300,
): JudgeSummary {
  const states = { shown: 0, partly_masked: 0, hidden: 0, blocked: 0 };
  const byCategory = new Map<RuleCategory, { rule: number; model: number }>();
  const times: number[] = [];
  let operator = 0;
  for (const row of rows) {
    states[row.state] += 1;
    if (reviewedByOperator(row.rule_hits ?? [])) operator += 1;
    for (const c of categoriesFromHits(row.rule_hits ?? [])) {
      const slot = byCategory.get(c.category) ?? { rule: 0, model: 0 };
      slot[c.source] += 1;
      byCategory.set(c.category, slot);
    }
    if (typeof row.judge_ms === "number") times.push(row.judge_ms);
  }
  times.sort((a, b) => a - b);
  const pick = (q: number) =>
    times.length
      ? times[Math.min(times.length - 1, Math.floor(times.length * q))]
      : null;
  return {
    total: rows.length,
    states,
    categories: [...byCategory.entries()]
      .map(([category, n]) => ({ category, ...n }))
      .sort((a, b) => b.rule + b.model - (a.rule + a.model)),
    judged: times.length,
    late: times.filter((t) => t > lateMs).length,
    operator,
    p50: pick(0.5),
    p95: pick(0.95),
  };
}

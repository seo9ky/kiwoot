import { applyRules, normalize } from "@/lib/keeper/rules";
import { MODEL_POINTS, modelActs, type JudgeAnswer } from "@/lib/keeper/judge";

// 규칙 판정과 모델 판정을 합쳐요. 채팅 보내기(app/nest/[id]/chat-actions.ts)와
// 가상 이용자 활동 엔진(lib/crowd/run.ts)이 같은 판정을 쓰게 한곳에 둬요.

export type Rules = ReturnType<typeof applyRules>;

// 모델에 보낼 글: 규칙이 가린 글이면 가린 뒤의 글, 아니면 정리한 글이에요.
export function judgeText(body: string, rules: Rules): string {
  return rules.state === "shown"
    ? normalize(body).trim()
    : (rules.shownBody ?? body);
}

// 규칙 결과에 모델 판정을 더해요(모델은 KEEPER_MODEL_ACTS가 켜졌을 때만 가려요).
export function verdict(rules: Rules, answer: JudgeAnswer | null) {
  let state = rules.state;
  let shownBody = rules.shownBody;
  let points = rules.points;
  let reason = rules.reason;
  const ruleHits = rules.hits.map((h) => h.rule);
  if (
    answer &&
    modelActs() &&
    answer.flags.length > 0 &&
    (state === "shown" || state === "partly_masked")
  ) {
    state = "hidden";
    shownBody = null;
    points = Math.max(points, MODEL_POINTS);
    reason = "둥지 지킴이 판정";
    ruleHits.push(...answer.flags.map((f) => `model:${f}`));
  }
  return { state, shownBody, points, reason, ruleHits };
}

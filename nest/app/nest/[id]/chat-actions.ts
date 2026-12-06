"use server";

import { after } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { applyRules, CATEGORY_TEXT } from "@/lib/keeper/rules";
import { categoriesFromHits } from "@/lib/keeper/reasons";
import {
  callJudge,
  JUDGE_LATE_MS,
  JUDGE_WAIT_MS,
  MODEL_POINTS,
  modelActs,
  type JudgeAnswer,
} from "@/lib/keeper/judge";
import {
  CHANNEL_EVENTS,
  CHAT_MAX_CHARS,
  type ChatLine,
  type SendResult,
} from "@/lib/chat-types";

// 채팅 한 건이 가는 길(노션 17절):
// 1 로그인 확인 → 2 둥지 지킴이 판정(규칙 → 모델) → 3 post_chat()이 문 앞 확인·저장·벌점·조치를 한 번에
// → 4 가린 뒤의 글만 채널 'nest:<id>'로 내보내요. 원문은 채널로 나가지 않아요.

type PostChatRow =
  | { ok: false; code: string; ends_at?: string }
  | {
      ok: true;
      message: {
        id: number;
        nickname: string | null;
        shown_body: string | null;
        state: ChatLine["state"];
        created_at: string;
      };
      points_total: number;
      sanction: {
        kind: "mute" | "stop";
        minutes: number | null;
        ends_at: string;
        reason: string;
      } | null;
    };

const GATE_CODES = [
  "no_nest",
  "closed",
  "stopped",
  "muted",
  "frozen",
  "too_fast",
] as const;

export async function sendChat(input: {
  nestId: number;
  body: string;
  accessToken: string;
  nickname: string;
}): Promise<SendResult> {
  const pub = getSupabase();
  const admin = getSupabaseAdmin();
  if (!pub || !admin) return { ok: false, code: "no_config" };

  const body = input.body.trim();
  if (!body) return { ok: false, code: "empty" };
  if (body.length > CHAT_MAX_CHARS) return { ok: false, code: "too_long" };
  if (!Number.isInteger(input.nestId) || input.nestId <= 0)
    return { ok: false, code: "no_nest" };

  // 1 로그인 확인: 브라우저가 보낸 토큰으로 사람을 확인해요.
  const { data: auth, error: authError } = await pub.auth.getUser(
    input.accessToken,
  );
  if (authError || !auth.user) return { ok: false, code: "not_signed_in" };

  // 2 판정: 규칙은 바로, 모델은 0.3초까지만 기다려요.
  const rules = applyRules(body);
  const judging = callJudge(rules.shownBody ?? body, JUDGE_LATE_MS);
  const early = await Promise.race([
    judging,
    new Promise<"late">((resolve) =>
      setTimeout(() => resolve("late"), JUDGE_WAIT_MS),
    ),
  ]);
  const answer: JudgeAnswer | null = early === "late" ? null : early;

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

  // 3 저장(문 앞 확인 포함)
  const { data, error } = await admin.rpc("post_chat", {
    p_nest_id: input.nestId,
    p_user_id: auth.user.id,
    p_nickname: input.nickname,
    p_body: body,
    p_shown_body: shownBody,
    p_state: state,
    p_rule_hits: ruleHits,
    p_model_scores: answer?.scores ?? null,
    p_judge_ms: answer?.ms ?? null,
    p_points: points,
    p_reason: reason,
  });
  if (error || !data) {
    // 원인만 기록해요. 채팅 원문은 남기지 않고, 비밀 키처럼 보이는 값은 가려요.
    console.error(
      "[chat] post_chat 실패",
      safeLog(error?.code),
      safeLog(error?.message),
      safeLog(error?.details),
      safeLog(error?.hint),
    );
    return { ok: false, code: "error" };
  }
  const row = data as PostChatRow;
  if (!row.ok) {
    const code = (GATE_CODES as readonly string[]).includes(row.code)
      ? (row.code as (typeof GATE_CODES)[number])
      : "error";
    return { ok: false, code, endsAt: row.ends_at };
  }

  const line: ChatLine = {
    id: row.message.id,
    nickname: row.message.nickname,
    shownBody: row.message.shown_body,
    state: row.message.state,
    createdAt: row.message.created_at,
  };

  // 4 내보내기: 전송 차단은 내보내지 않아요.
  const channel = admin.channel(`nest:${input.nestId}`, {
    config: { private: true },
  });
  if (line.state !== "blocked") {
    await channel.httpSend(CHANNEL_EVENTS.message, line).catch(() => undefined);
  }

  // 판정이 늦으면: 먼저 보낸 뒤, 답이 오면 점수를 적고(모델이 걸면) 가려요.
  if (early === "late") {
    after(async () => {
      const late = await judging;
      if (!late) return;
      if (
        modelActs() &&
        late.flags.length > 0 &&
        (line.state === "shown" || line.state === "partly_masked")
      ) {
        const { data: hidden } = await admin.rpc("hide_chat", {
          p_message_id: line.id,
          p_model_scores: late.scores,
          p_judge_ms: late.ms,
          p_points: MODEL_POINTS,
          p_reason: "둥지 지킴이 판정(늦게 옴)",
        });
        if ((hidden as { ok?: boolean } | null)?.ok) {
          await channel
            .httpSend(CHANNEL_EVENTS.hide, { id: line.id })
            .catch(() => undefined);
        }
      } else {
        await admin.rpc("record_chat_scores", {
          p_message_id: line.id,
          p_model_scores: late.scores,
          p_judge_ms: late.ms,
        });
      }
    });
  }

  if (line.state === "blocked") {
    return { ok: false, code: "blocked" };
  }

  return {
    ok: true,
    line,
    notice:
      line.state === "shown"
        ? null
        : `${reason ?? "둥지 지킴이 판정"} 때문에 ${line.state === "hidden" ? "가린 채팅이 됐어요" : "일부를 가렸어요"}.`,
    sanction: row.sanction
      ? {
          kind: row.sanction.kind,
          minutes: row.sanction.minutes,
          endsAt: row.sanction.ends_at,
          reason: row.sanction.reason,
        }
      : null,
  };
}

// '이유 보기': 가린 채팅이 어떤 구분에 걸렸는지만 돌려줘요. 원문·점수·닉네임은 돌려주지 않아요.
// 전송 차단 글은 채팅에 나가지 않으니 돌려주지 않아요.
export type ChatReason =
  { ok: true; reasons: { text: string; byModel: boolean }[] } | { ok: false };

export async function explainChat(input: {
  nestId: number;
  messageId: number;
}): Promise<ChatReason> {
  const admin = getSupabaseAdmin();
  if (
    !admin ||
    !Number.isInteger(input.nestId) ||
    !Number.isInteger(input.messageId)
  )
    return { ok: false };
  const { data, error } = await admin
    .from("chat_messages")
    .select("state, rule_hits")
    .eq("id", input.messageId)
    .eq("nest_id", input.nestId)
    .maybeSingle();
  if (error || !data) return { ok: false };
  const row = data as { state: string; rule_hits: string[] | null };
  if (row.state !== "hidden" && row.state !== "partly_masked")
    return { ok: false };
  const found = categoriesFromHits(row.rule_hits ?? []);
  return {
    ok: true,
    reasons: found.length
      ? found.map((c) => ({
          text: CATEGORY_TEXT[c.category],
          byModel: c.source === "model",
        }))
      : // 판정이 늦게 와서 가린 글은 구분이 기록되지 않아요(점수만 남아요)
        [{ text: "둥지 지킴이 모델 판정", byModel: true }],
  };
}

function safeLog(value: unknown): string {
  return String(value ?? "")
    .replace(/sb_(secret|publishable)_[\w-]+/g, "<key>")
    .replace(/eyJ[\w.-]+/g, "<jwt>")
    .slice(0, 300);
}

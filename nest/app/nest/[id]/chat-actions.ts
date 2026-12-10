"use server";

import { after } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { applyRules, CATEGORY_TEXT, countRepeats, type RecentPageRow } from "@/lib/keeper/rules";
import { judgeText, verdict, type Rules } from "@/lib/keeper/verdict";
import {
  categoriesFromHits,
  OPERATOR_TEXT,
  reviewedByOperator,
} from "@/lib/keeper/reasons";
import { ensureProfileFor } from "@/lib/profile-server";
import { isBlankChat, warningText, type SanctionKind } from "@/lib/chat-text";
import { keeperElection } from "@/lib/keeper/settings";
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
  type SanctionEvent,
  type SendResult,
} from "@/lib/chat-types";

// 채팅 한 건이 가는 길(노션 17절):
// 1 로그인 확인 → 2 둥지 지킴이 판정(규칙 → 모델)과 프로필(닉네임) 준비 → 3 post_chat()이 문 앞 확인·저장·벌점·조치를 한 번에
// → 4 가린 뒤의 글만 채널 'nest:<id>'로 내보내요. 원문은 채널로 나가지 않아요.

type PostChatRow =
  | { ok: false; code: string; ends_at?: string; seconds?: number }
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
      warning?: boolean; // 첫 위반이라 경고만(DB 변경 41번)
      sanction: SanctionRow | null;
    };

const GATE_CODES = [
  "no_nest",
  "closed",
  "stopped",
  "muted",
  "frozen",
  "slow",
  "muted_all",
  "suspended",
  "banned",
  "too_fast",
] as const;

type SanctionRow = {
  kind: SanctionKind;
  minutes: number | null;
  ends_at: string;
  reason: string;
};

// DB 함수가 아직 없을 때(DB 변경 20번 전)
function missingFunction(error: { code?: string } | null): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

type Channel = ReturnType<
  NonNullable<ReturnType<typeof getSupabaseAdmin>>["channel"]
>;

// 누군가 채팅 금지·정지를 받았다고 알려요. 누구인지는 보내지 않아요.
async function sendSanctionEvent(channel: Channel, row: SanctionRow | null) {
  if (!row) return;
  const event: SanctionEvent = { kind: row.kind, minutes: row.minutes };
  await channel.httpSend(CHANNEL_EVENTS.sanction, event).catch(() => undefined);
}

export async function sendChat(input: {
  nestId: number;
  body: string;
  accessToken: string;
  nickname: string;
}): Promise<SendResult> {
  const pub = getSupabase();
  const admin = getSupabaseAdmin();
  if (!pub || !admin) return { ok: false, code: "no_config" };
  if (typeof input?.body !== "string" || typeof input.accessToken !== "string")
    return { ok: false, code: "error" };

  const body = input.body.trim();
  // 보이지 않는 글자(폭 없는 공백·한글 채움 문자·점자 빈칸 등)만 있으면 빈 글이에요.
  if (isBlankChat(body)) return { ok: false, code: "empty" };
  if (body.length > CHAT_MAX_CHARS) return { ok: false, code: "too_long" };
  if (!Number.isInteger(input.nestId) || input.nestId <= 0)
    return { ok: false, code: "no_nest" };

  // 1 로그인 확인: 브라우저가 보낸 토큰으로 사람을 확인해요.
  const { data: auth, error: authError } = await pub.auth.getUser(
    input.accessToken,
  );
  if (authError || !auth.user) return { ok: false, code: "not_signed_in" };
  const userId = auth.user.id;

  // 2 판정: 규칙은 바로, 모델은 0.3초까지만 기다려요. 그동안 프로필(닉네임)을 준비해요.
  // 선거 기간(설정값)에는 공인을 향한 욕설 낱말이 든 글도 가려요(노션 3-1).
  const election = await keeperElection(admin);
  const firstRules = applyRules(body, { election });
  const judging = startJudge(body, firstRules);
  const [profile, early] = await Promise.all([
    ensureProfileFor(
      admin,
      userId,
      typeof input.nickname === "string" ? input.nickname : "",
    ),
    Promise.race([judging, lateAfterWait()]),
  ]);
  if (!profile.ok) return { ok: false, code: profile.code };
  const nickname = profile.nickname;
  const answer: JudgeAnswer | null = early === "late" ? null : early;
  // 같은 글 되풀이(도배, 12/10 가안): 이 사람이 1분 안에 같은 글을 두 번 넘게 보냈으면 이번 글을 가려요.
  const repeats = await recentRepeats(admin, input.nestId, nickname, body);
  const rules = repeats > 0 ? applyRules(body, { election, repeats }) : firstRules;
  const { state, shownBody, points, reason, ruleHits } = verdict(rules, answer);

  // 3 저장(문 앞 확인 포함)
  const { data, error } = await admin.rpc("post_chat", {
    p_nest_id: input.nestId,
    p_user_id: userId,
    p_nickname: nickname,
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
    return { ok: false, code: "error", nickname };
  }
  const row = data as PostChatRow;
  if (!row.ok) {
    const code = (GATE_CODES as readonly string[]).includes(row.code)
      ? (row.code as (typeof GATE_CODES)[number])
      : "error";
    return {
      ok: false,
      code,
      endsAt: row.ends_at,
      seconds: row.seconds,
      nickname,
    };
  }

  const line: ChatLine = {
    id: row.message.id,
    nickname: row.message.nickname,
    shownBody: row.message.shown_body,
    state: row.message.state,
    createdAt: row.message.created_at,
  };
  // 화면이 잠글 이름: 보이는 글은 DB가 돌려준 이름, 가린 글은 프로필에서 읽어요.
  let profileName = row.message.nickname;
  if (!profileName) {
    const { data: p } = await admin
      .from("profiles")
      .select("nickname")
      .eq("id", userId)
      .maybeSingle();
    profileName = (p as { nickname?: string } | null)?.nickname ?? nickname;
  }

  // 4 내보내기: 전송 차단은 내보내지 않아요.
  const channel = admin.channel(`nest:${input.nestId}`, {
    config: { private: true },
  });
  if (line.state !== "blocked") {
    await channel.httpSend(CHANNEL_EVENTS.message, line).catch(() => undefined);
  }
  await sendSanctionEvent(channel, row.sanction);

  // 판정이 늦으면: 먼저 보낸 뒤, 답이 오면 점수를 적고(모델이 걸면) 가려요.
  if (early === "late") after(() => judgeLate(admin, channel, line, judging));

  if (line.state === "blocked") {
    return {
      ok: false,
      code: "blocked",
      nickname: profileName,
      messageId: line.id,
      sanction: toSanction(row.sanction),
      warning: Boolean(row.warning),
    };
  }

  return {
    ok: true,
    line,
    nickname: profileName,
    warning: Boolean(row.warning),
    notice: row.warning
      ? warningText(reason)
      : line.state === "shown"
        ? null
        : `${reason ?? "둥지 지킴이 판정"} 때문에 ${line.state === "hidden" ? "가린 채팅이 됐어요" : "일부를 가렸어요"}.`,
    sanction: toSanction(row.sanction),
  };
}

// 최근 30줄에서 같은 사람 · 같은 글 · 1분 안의 줄 수. 못 읽으면 0(막지 않아요).
async function recentRepeats(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  nestId: number,
  nickname: string,
  body: string,
): Promise<number> {
  const { data, error } = await admin.rpc("chat_page", { p_nest_id: nestId, p_before_id: null, p_limit: 30 });
  if (error || !Array.isArray(data)) return 0;
  return countRepeats(data as RecentPageRow[], nickname, body, Date.now());
}

function startJudge(body: string, rules: Rules) {
  return callJudge(judgeText(body, rules), JUDGE_LATE_MS);
}

function lateAfterWait() {
  return new Promise<"late">((resolve) =>
    setTimeout(() => resolve("late"), JUDGE_WAIT_MS),
  );
}

// 늦게 온 판정: 점수를 적고, 모델이 걸면 그 글을 가려요(새 글 · 고친 글 같이 써요).
async function judgeLate(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  channel: Channel,
  line: ChatLine,
  judging: Promise<JudgeAnswer | null>,
) {
  const late = await judging;
  if (!late) return;
  if (
    modelActs() &&
    late.flags.length > 0 &&
    (line.state === "shown" || line.state === "partly_masked")
  ) {
    const reasonText = "둥지 지킴이 판정(늦게 옴)";
    let res = await admin.rpc("hide_chat_late", {
      p_message_id: line.id,
      p_hits: late.flags.map((f) => `model:${f}`),
      p_model_scores: late.scores,
      p_judge_ms: late.ms,
      p_points: MODEL_POINTS,
      p_reason: reasonText,
    });
    if (missingFunction(res.error)) {
      res = await admin.rpc("hide_chat", {
        p_message_id: line.id,
        p_model_scores: late.scores,
        p_judge_ms: late.ms,
        p_points: MODEL_POINTS,
        p_reason: reasonText,
      });
    }
    const hidden = res.data as {
      ok?: boolean;
      sanction?: SanctionRow | null;
    } | null;
    if (hidden?.ok) {
      await channel
        .httpSend(CHANNEL_EVENTS.hide, { id: line.id })
        .catch(() => undefined);
      await sendSanctionEvent(channel, hidden.sanction ?? null);
    }
  } else {
    await admin.rpc("record_chat_scores", {
      p_message_id: line.id,
      p_model_scores: late.scores,
      p_judge_ms: late.ms,
    });
  }
}

function toSanction(row: SanctionRow | null | undefined) {
  return row
    ? {
        kind: row.kind,
        minutes: row.minutes,
        endsAt: row.ends_at,
        reason: row.reason,
      }
    : null;
}

type EditChatRow =
  | {
      ok: false;
      code: string;
      ends_at?: string;
      seconds?: number;
      warning?: boolean;
      sanction?: SanctionRow | null;
    }
  | {
      ok: true;
      message: {
        id: number;
        nickname: string | null;
        shown_body: string | null;
        state: ChatLine["state"];
        created_at: string;
        edited_at: string;
      };
      warning?: boolean;
      sanction: SanctionRow | null;
    };

const EDIT_CODES = [
  ...GATE_CODES,
  "no_message",
  "not_owner",
  "deleted",
  "not_editable",
  "same",
] as const;

// 내 채팅 고치기(12/7 석이 요청, DB 변경 23번, 가안): 고친 글도 새 글과 같은 판정을 받고,
// edit_chat()이 문 앞 확인 · 고치기 전 글 남기기 · 벌점을 한 번에 해요. 가린 뒤의 글만 'edit' 알림으로 내보내요.
export async function editChat(input: {
  nestId: number;
  messageId: number;
  body: string;
  accessToken: string;
}): Promise<SendResult> {
  const pub = getSupabase();
  const admin = getSupabaseAdmin();
  if (!pub || !admin) return { ok: false, code: "no_config" };
  if (
    typeof input?.body !== "string" ||
    typeof input.accessToken !== "string" ||
    !Number.isInteger(input.messageId) ||
    input.messageId <= 0
  )
    return { ok: false, code: "error" };
  const body = input.body.trim();
  if (isBlankChat(body)) return { ok: false, code: "empty" };
  if (body.length > CHAT_MAX_CHARS) return { ok: false, code: "too_long" };
  if (!Number.isInteger(input.nestId) || input.nestId <= 0)
    return { ok: false, code: "no_nest" };

  const { data: auth, error: authError } = await pub.auth.getUser(
    input.accessToken,
  );
  if (authError || !auth.user) return { ok: false, code: "not_signed_in" };
  const userId = auth.user.id;

  const rules = applyRules(body, { election: await keeperElection(admin) });
  const judging = startJudge(body, rules);
  const early = await Promise.race([judging, lateAfterWait()]);
  const answer: JudgeAnswer | null = early === "late" ? null : early;
  const v = verdict(rules, answer);

  const { data, error } = await admin.rpc("edit_chat", {
    p_message_id: input.messageId,
    p_user_id: userId,
    p_body: body,
    p_shown_body: v.shownBody,
    p_state: v.state,
    p_rule_hits: v.ruleHits,
    p_model_scores: answer?.scores ?? null,
    p_judge_ms: answer?.ms ?? null,
    p_points: v.points,
    p_reason: v.reason,
  });
  if (error || !data) {
    console.error(
      "[chat] edit_chat 실패",
      safeLog(error?.code),
      safeLog(error?.message),
    );
    return { ok: false, code: "error" };
  }
  const row = data as EditChatRow;
  const channel = admin.channel(`nest:${input.nestId}`, {
    config: { private: true },
  });
  if (!row.ok) {
    await sendSanctionEvent(channel, row.sanction ?? null);
    if (row.code === "blocked")
      return {
        ok: false,
        code: "blocked",
        messageId: input.messageId,
        sanction: toSanction(row.sanction),
        warning: Boolean(row.warning),
      };
    const code = (EDIT_CODES as readonly string[]).includes(row.code)
      ? (row.code as (typeof EDIT_CODES)[number])
      : "error";
    return { ok: false, code, endsAt: row.ends_at, seconds: row.seconds };
  }

  const line: ChatLine = {
    id: row.message.id,
    nickname: row.message.nickname,
    shownBody: row.message.shown_body,
    state: row.message.state,
    createdAt: row.message.created_at,
    editedAt: row.message.edited_at,
  };
  // 가려졌으면 'hide'로, 아니면 고친 글을 내보내요.
  if (line.state === "hidden")
    await channel
      .httpSend(CHANNEL_EVENTS.hide, { id: line.id })
      .catch(() => undefined);
  else await channel.httpSend(CHANNEL_EVENTS.edit, line).catch(() => undefined);
  await sendSanctionEvent(channel, row.sanction);
  if (early === "late") after(() => judgeLate(admin, channel, line, judging));

  return {
    ok: true,
    line,
    nickname: null,
    warning: Boolean(row.warning),
    notice: row.warning
      ? warningText(v.reason)
      : line.state === "shown"
        ? null
        : `${v.reason ?? "둥지 지킴이 판정"} 때문에 ${line.state === "hidden" ? "가린 채팅이 됐어요" : "일부를 가렸어요"}.`,
    sanction: toSanction(row.sanction),
  };
}

// '이유 보기': 가린 채팅이 어떤 구분에 걸렸는지만 돌려줘요. 원문·점수·닉네임은 돌려주지 않아요.
// 전송 차단 글은 채팅에 나가지 않으니 돌려주지 않아요.
// byOperator: 운영자가 신고를 확인하고 가린 글('operator:report')
export type ChatReason =
  | {
      ok: true;
      reasons: { text: string; byModel: boolean; byOperator?: boolean }[];
      byOperator: boolean;
    }
  | { ok: false };

export async function explainChat(input: {
  nestId: number;
  messageId: number;
}): Promise<ChatReason> {
  const admin = getSupabaseAdmin();
  if (
    !admin ||
    !Number.isInteger(input?.nestId) ||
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
  const hits = row.rule_hits ?? [];
  const byOperator = reviewedByOperator(hits);
  const reasons: { text: string; byModel: boolean; byOperator?: boolean }[] =
    categoriesFromHits(hits).map((c) => ({
      text: CATEGORY_TEXT[c.category],
      byModel: c.source === "model",
    }));
  if (byOperator)
    reasons.push({ text: OPERATOR_TEXT, byModel: false, byOperator: true });
  return {
    ok: true,
    byOperator,
    reasons: reasons.length
      ? reasons
      : // 옛 늦은 판정(DB 변경 20번 전)으로 가린 글은 구분이 기록되지 않아요(점수만 남아요)
        [{ text: "둥지 지킴이 모델 판정", byModel: true }],
  };
}

function safeLog(value: unknown): string {
  return String(value ?? "")
    .replace(/sb_(secret|publishable)_[\w-]+/g, "<key>")
    .replace(/eyJ[\w.-]+/g, "<jwt>")
    .slice(0, 300);
}

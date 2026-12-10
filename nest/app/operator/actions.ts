"use server";

import { cookies } from "next/headers";
import { after } from "next/server";
import {
  CHANNEL_EVENTS,
  type ChatLine,
  type ClosedEvent,
  type FreezeEvent,
  type SanctionEvent,
  type SlowEvent,
} from "@/lib/chat-types";
import { forgetKeeperSettings } from "@/lib/keeper/settings";
import {
  isOperator,
  OPERATOR_COOKIE,
  OPERATOR_COOKIE_MAX_AGE,
  operatorToken,
  passcodeMatches,
} from "@/lib/operator";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { clampScale } from "@/lib/crowd/engine";
import { runBurst, updateCrowdSettings } from "@/lib/crowd/run";

// 운영자 서버 함수. 모두 운영자 쿠키를 먼저 확인해요. DB는 비밀 키 연결로만 바꿔요.

export type OperatorResult =
  | { ok: true; message?: string }
  | { ok: false; message: string };

type Failure = { ok: false; message: string };

const NOT_OPERATOR: Failure = {
  ok: false,
  message: "운영자로 들어와 있지 않아요. 화면을 새로고침해 다시 들어와 주세요.",
};
const NO_CONFIG: Failure = {
  ok: false,
  message: "서버 설정 전이에요(SUPABASE_SECRET_KEY).",
};
const FAILED: Failure = {
  ok: false,
  message: "처리하지 못했어요. 잠시 뒤 다시 해 주세요.",
};
// 알림이 안 가도 DB는 바뀌었어요. 이용자 화면은 새로고침하거나 다시 읽을 때 맞춰요.
const NOT_SENT = " 다만 이용자 화면에 바로 알리지 못했어요(새로고침하면 보여요).";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function operatorLogin(input: string): Promise<OperatorResult> {
  // 암호 맞히기를 느리게 해요. 틀리면 더 기다려요.
  await wait(400);
  const token = operatorToken();
  if (!token)
    return {
      ok: false,
      message: "운영자 암호가 설정되지 않았어요(OPERATOR_PASSCODE).",
    };
  if (!passcodeMatches(String(input ?? ""))) {
    await wait(600);
    return { ok: false, message: "암호가 맞지 않아요." };
  }
  (await cookies()).set(OPERATOR_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: OPERATOR_COOKIE_MAX_AGE,
  });
  return { ok: true };
}

export async function operatorLogout(): Promise<OperatorResult> {
  (await cookies()).delete(OPERATOR_COOKIE);
  return { ok: true };
}

type RpcAnswer = { ok: boolean; code?: string; nest_id?: number };

const CODE_TEXT: Record<string, string> = {
  no_sanction: "조치를 찾지 못했어요.",
  not_requested: "이미 정한 이의제기예요.",
  bad_decision: "고를 수 없는 처리예요.",
  no_statement: "발언을 찾지 못했어요.",
  already_open: "이미 둥지가 있어요.",
  not_classified:
    "섹터 분류 전 발언이라 열 수 없어요. 분류(report.classify)를 마친 뒤 열어 주세요.",
  not_open: "이미 닫힌 둥지예요.",
  no_nest: "둥지를 찾지 못했어요.",
  no_message: "글을 찾지 못했어요.",
  not_pending: "이미 정한 임시 이용 정지예요.",
  bad_patch: "설정 값이 맞지 않아요.",
  bad_value: "설정 값이 맞지 않아요.",
  unknown_key: "모르는 설정이에요.",
};

type AdminResult = { ok: true; data: unknown } | (Failure & { missing?: boolean });

// DB 함수가 없을 때(DB 변경 적용 전) PostgREST가 돌려주는 코드
function missingFunction(code: string | undefined): boolean {
  return code === "PGRST202" || code === "42883";
}

async function callAdmin(
  fn: string,
  args: Record<string, unknown>,
): Promise<AdminResult> {
  try {
    if (!(await isOperator())) return NOT_OPERATOR;
    const admin = getSupabaseAdmin();
    if (!admin) return NO_CONFIG;
    const { data, error } = await admin.rpc(fn, args);
    if (error) {
      console.error("[operator]", fn, error.code, error.message.slice(0, 200));
      return {
        ok: false,
        message: FAILED.message,
        missing: missingFunction(error.code),
      };
    }
    const answer = data as RpcAnswer | null;
    if (answer && answer.ok === false) {
      return {
        ok: false,
        message: CODE_TEXT[answer.code ?? ""] ?? "처리하지 못했어요.",
      };
    }
    return { ok: true, data };
  } catch (e) {
    console.error("[operator]", fn, e instanceof Error ? e.name : "error");
    return FAILED;
  }
}

// 채널 'nest:<id>'로 알려요. 보냈으면 true.
async function broadcast(
  nestId: number,
  event: string,
  payload: object,
): Promise<boolean> {
  try {
    const admin = getSupabaseAdmin();
    if (!admin) return false;
    const res = await admin
      .channel(`nest:${nestId}`, { config: { private: true } })
      .httpSend(event, payload);
    return res.success;
  } catch {
    return false;
  }
}

function done(message: string, sent = true): OperatorResult {
  return { ok: true, message: sent ? message : message + NOT_SENT };
}

export async function openNest(statementId: number): Promise<OperatorResult> {
  const res = await callAdmin("open_nest", {
    p_statement_id: statementId,
    p_hours: 24,
  });
  if (!res.ok) return res;
  return done(
    `둥지 ${(res.data as RpcAnswer).nest_id}번을 열었어요. 섹터·종목은 둥지 리포트(report.build --nest)가 채워요.`,
  );
}

// 닫으면 채팅 시트가 바로 '닫힌 둥지'로 바뀌게 알려요. 그 둥지의 얼림·채팅 정지는 DB가 끝내요.
export async function closeNest(nestId: number): Promise<OperatorResult> {
  const res = await callAdmin("close_nest", { p_nest_id: nestId });
  if (!res.ok) return res;
  const event: ClosedEvent = { closedAt: new Date().toISOString() };
  const sent = await broadcast(nestId, CHANNEL_EVENTS.closed, event);
  return done(`둥지 ${nestId}번을 닫았어요.`, sent);
}

export async function reopenNest(nestId: number): Promise<OperatorResult> {
  const res = await callAdmin("reopen_nest", {
    p_nest_id: nestId,
    p_hours: 24,
  });
  return res.ok
    ? done(`둥지 ${nestId}번을 지금부터 24시간 다시 열었어요.`)
    : res;
}

// 채팅창 얼리기: 한 시간 안에 첫 번째 1분, 두 번째 2분, 세 번째부터 3분. 모두에게 알려요.
export async function freezeNest(nestId: number): Promise<OperatorResult> {
  const res = await callAdmin("freeze_nest", {
    p_nest_id: nestId,
    p_reasons: ["운영자"],
  });
  if (!res.ok) return res;
  const answer = res.data as { minutes: number; ends_at: string };
  const event: FreezeEvent = {
    endsAt: answer.ends_at,
    minutes: answer.minutes,
    reasons: ["운영자"],
    auto: false,
  };
  const sent = await broadcast(nestId, CHANNEL_EVENTS.freeze, event);
  return done(`둥지 ${nestId}번 채팅창을 ${answer.minutes}분 얼렸어요.`, sent);
}

// 슬로우 모드(노션 5절 과열 첫 단계, DB 변경 42번): 한 사람이 몇 초(설정)에 한 글만 보내요. 모두에게 알려요.
export async function slowNest(nestId: number): Promise<OperatorResult> {
  const res = await callAdmin("slow_nest", {
    p_nest_id: nestId,
    p_reasons: ["운영자"],
  });
  if (!res.ok) return res;
  const answer = res.data as { seconds: number; ends_at: string; already: boolean };
  if (answer.already)
    return done(`둥지 ${nestId}번은 이미 ${koreanClock(answer.ends_at)}까지 슬로우 모드예요.`);
  const event: SlowEvent = {
    endsAt: answer.ends_at,
    seconds: answer.seconds,
    reasons: ["운영자"],
    auto: false,
  };
  const sent = await broadcast(nestId, CHANNEL_EVENTS.slow, event);
  return done(
    `둥지 ${nestId}번을 ${koreanClock(answer.ends_at)}까지 슬로우 모드로 바꿨어요(${answer.seconds}초에 한 글).`,
    sent,
  );
}

function koreanClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// 임시 이용 정지 검토(노션 4절 5회 이상 · 레드라인): 영구 이용 정지로 바꾸거나 풀어 줘요.
export async function reviewSuspension(
  sanctionId: number,
  decision: "ban" | "release",
): Promise<OperatorResult> {
  const res = await callAdmin("review_suspension", {
    p_sanction_id: sanctionId,
    p_decision: decision,
  });
  if (!res.ok) return res;
  if (decision === "release") return done("임시 이용 정지를 풀었어요. 위반 기록은 그대로예요.");
  const answer = res.data as { nest_id: number };
  const event: SanctionEvent = { kind: "ban", minutes: null };
  const sent = await broadcast(answer.nest_id, CHANNEL_EVENTS.sanction, event);
  return done("영구 이용 정지로 바꿨어요.", sent);
}

// 선거 기간(노션 3-1): 켜면 공인을 향한 욕설 낱말이 든 글도 가려요. 서버마다 30초 안에 바뀌어요.
export async function setElection(on: boolean): Promise<OperatorResult> {
  const res = await callAdmin("set_keeper_settings", {
    p_patch: { election: Boolean(on) },
  });
  if (!res.ok) return res;
  forgetKeeperSettings();
  return done(
    on
      ? "선거 기간을 켰어요. 30초 안에 모든 채팅에 걸려요."
      : "선거 기간을 껐어요. 30초 안에 모든 채팅에 걸려요.",
  );
}

// 검토: 판정이 맞으면 confirmed, 되돌리면 글을 다시 보이게 하고 그 글의 벌점을 지워요.
export async function reviewChat(
  messageId: number,
  decision: "confirmed" | "overturned",
): Promise<OperatorResult> {
  const res = await callAdmin("review_chat", {
    p_message_id: messageId,
    p_decision: decision,
  });
  if (!res.ok) return res;
  const answer = res.data as {
    restored: boolean;
    nest_id?: number;
    message?: {
      id: number;
      nickname: string | null;
      shown_body: string | null;
      state: ChatLine["state"];
      created_at: string;
    };
  };
  if (answer.restored && answer.message && answer.nest_id) {
    const line: ChatLine = {
      id: answer.message.id,
      nickname: answer.message.nickname,
      shownBody: answer.message.shown_body,
      state: answer.message.state,
      createdAt: answer.message.created_at,
    };
    const sent = await broadcast(answer.nest_id, CHANNEL_EVENTS.restore, line);
    return done("되돌렸어요. 글이 다시 보이고 그 글의 벌점은 지웠어요.", sent);
  }
  return done("판정이 맞다고 표시했어요.");
}

// 이상 투표: 둥지·종목·방향 묶음마다 정상으로 넣기(cleared) 또는 빼기(excluded)
export async function reviewHeldVotes(
  nestId: number,
  stockId: string,
  direction: "up" | "down",
  decision: "cleared" | "excluded",
): Promise<OperatorResult> {
  const res = await callAdmin("review_held_votes", {
    p_nest_id: nestId,
    p_stock_id: stockId,
    p_direction: direction,
    p_decision: decision,
  });
  if (!res.ok) return res;
  const n = (res.data as { count?: number }).count ?? 0;
  return done(
    decision === "cleared" ? `${n}표를 정상으로 넣었어요.` : `${n}표를 뺐어요.`,
  );
}

// 이상 투표: 한 둥지의 확인 중 표를 한 번에(시연에서 관객 표가 한꺼번에 묶일 때)
export async function reviewHeldVotesNest(
  nestId: number,
  decision: "cleared" | "excluded",
): Promise<OperatorResult> {
  const res = await callAdmin("review_held_votes_nest", {
    p_nest_id: nestId,
    p_decision: decision,
  });
  if (!res.ok) {
    return res.missing
      ? {
          ok: false,
          message:
            "DB 변경 20번을 적용한 뒤에 쓸 수 있어요. 지금은 종목별로 정해 주세요.",
        }
      : res;
  }
  const n = (res.data as { count?: number }).count ?? 0;
  return done(
    decision === "cleared"
      ? `둥지 ${nestId}번의 ${n}표를 모두 정상으로 넣었어요.`
      : `둥지 ${nestId}번의 ${n}표를 모두 뺐어요.`,
  );
}

// 신고된 채팅: 가리기(hidden: 가린 채팅으로 바꾸고 모두에게 알림) 또는 문제없음(kept)
export async function reviewReportedChat(
  messageId: number,
  decision: "hidden" | "kept",
): Promise<OperatorResult> {
  const res = await callAdmin("review_reported_chat", {
    p_message_id: messageId,
    p_decision: decision,
  });
  if (!res.ok) return res;
  const answer = res.data as { hidden: boolean; nest_id: number };
  if (answer.hidden) {
    const sent = await broadcast(answer.nest_id, CHANNEL_EVENTS.hide, {
      id: messageId,
    });
    return done("가린 채팅으로 바꿨어요.", sent);
  }
  return done("문제없음으로 표시했어요.");
}

// 이의제기: 조치 풀기(accepted: 지금 끝내고 그 조치를 부른 위반 기록을 지움, DB 변경 42번) 또는 그대로 두기(rejected)
export async function reviewAppeal(
  sanctionId: number,
  decision: "accepted" | "rejected",
): Promise<OperatorResult> {
  const res = await callAdmin("review_appeal", {
    p_sanction_id: sanctionId,
    p_decision: decision,
  });
  if (!res.ok) return res;
  return done(
    decision === "accepted"
      ? "조치를 풀고 그 위반 기록을 지웠어요."
      : "조치를 그대로 두었어요.",
  );
}

// ── 가상 이용자 활동 엔진(시연 커뮤니티 채우기 기획서 3 · 4절) ──────────────

// 켜고 끄기 · 세기. 켜면 다음 분부터 Vercel 예약 실행이 열린 둥지마다 활동을 넣어요(CRON_SECRET이 있어야 돌아요).
export async function setCrowdEngine(
  on: boolean,
  scale?: number,
): Promise<OperatorResult> {
  if (!(await isOperator())) return NOT_OPERATOR;
  const admin = getSupabaseAdmin();
  if (!admin) return NO_CONFIG;
  const next = await updateCrowdSettings(admin, (s) => ({
    ...s,
    on: Boolean(on),
    scale: typeof scale === "number" ? clampScale(scale) : s.scale,
  }));
  if (!next) return FAILED;
  if (!next.on) return done("가상 이용자 활동을 껐어요. 지금 도는 바퀴는 1분 안에 끝나요.");
  const cron = process.env.CRON_SECRET?.trim()
    ? ""
    : " 다만 서버에 CRON_SECRET이 없어 예약 실행이 엔진을 부르지 못해요(관리자가 Vercel에 넣어요).";
  return done(`가상 이용자 활동을 켰어요(세기 ${next.scale}). 다음 분부터 돌아요.${cron}`);
}

// 폭주 장면: 그 둥지에 40초 동안 채팅을 몰아 보내요. 응답은 바로 돌려주고 장면은 뒤에서 돌아요.
export async function startCrowdBurst(nestId: number): Promise<OperatorResult> {
  if (!(await isOperator())) return NOT_OPERATOR;
  const admin = getSupabaseAdmin();
  if (!admin) return NO_CONFIG;
  if (!Number.isInteger(nestId) || nestId <= 0) return FAILED;
  after(async () => {
    const res = await runBurst(admin, nestId);
    if (!res.ok) console.error("[crowd] 폭주 장면", nestId, res.code);
  });
  return done(
    `둥지 ${nestId}번에 폭주 장면을 시작했어요. 40초 동안 채팅이 몰리고, 끝난 뒤 새로고침하면 결과가 보여요.`,
  );
}

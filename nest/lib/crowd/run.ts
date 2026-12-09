import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { applyRules } from "@/lib/keeper/rules";
import {
  callJudge,
  JUDGE_WAIT_MS,
  judgeConfigured,
  type JudgeAnswer,
} from "@/lib/keeper/judge";
import { judgeText, verdict } from "@/lib/keeper/verdict";
import { CHANNEL_EVENTS, type ChatLine, type SanctionEvent } from "@/lib/chat-types";
import {
  BURST_REPEAT_LINES,
  FLAGGED_LINES,
  NEST_LINES,
  NEST_SECTOR_LINES,
  NEST_STOCK_LINES,
  ROOM_LINES,
  ROOM_STOCK_LINES,
  fillCrowdLine,
} from "@/lib/crowd/lines";
import {
  BURST,
  clampScale,
  ENGINE,
  planBurst,
  planTick,
  type EngineAction,
  type EngineBook,
  type EngineNest,
  type RecentChat,
} from "@/lib/crowd/engine";

// 가상 이용자 활동 엔진(시연 커뮤니티 채우기 기획서 3 · 4절)을 실제로 돌려요. 서버(비밀 키)에서만 불러요.
// - 한 바퀴: /api/crowd/tick(Vercel 예약 실행, 1분마다)이 runTick을 불러요. 설정 'crowd'가 켜져 있을 때만 돌아요.
// - 폭주 장면: 운영자 화면 단추가 runBurst를 불러요(켜짐과 상관없이 그 둥지 한 번).
// - 채팅은 실제 이용자와 같은 길이에요: 둥지 지킴이 판정(규칙 → 모델) → post_chat()(문 앞 확인 · 벌점 · 조치) →
//   가린 뒤의 글만 채널 'nest:<id>'로. 그래서 가린 채팅 · 채팅 금지 · 채팅 정지 · 자동 얼리기가 지금 규칙대로 일어나요.
// - 투표 · 하트 · 스크랩 · 모이 · 종목방 글은 DB 변경 36번의 crowd_* 함수로 넣어요(가상 이용자의 줄만, 같은 검사).
// - 채팅 원문은 밖으로 보내지 않아요. 판정은 우리 판정 함수(KEEPER_ENDPOINT_URL)와 규칙으로만 해요.

type Admin = SupabaseClient;

export type CrowdSettings = {
  on: boolean;
  scale: number;
  /** 마지막으로 돈 분(같은 분에 두 번 돌지 않게) */
  minute?: number;
  /** 엔진이 보낸 가상 채팅(모이를 줄 곳). 최근 10분만 */
  recent?: RecentChat[];
  last?: TickSummary;
  burst?: BurstSummary;
};

export type TickSummary = {
  at: string;
  nests: number;
  chats: number;
  hidden: number;
  votes: number;
  likes: number;
  scraps: number;
  feeds: number;
  rooms: number;
  /** 문 앞에서 막힌 채팅(얼림 · 채팅 금지 등): 까닭 → 줄 수 */
  stopped: Record<string, number>;
  errors: number;
};

export type BurstSummary = {
  at: string;
  nestId: number;
  planned: number;
  sent: number;
  hidden: number;
  sanctions: number;
  frozen: boolean;
};

const BOOK: EngineBook = {
  plain: NEST_LINES,
  sector: NEST_SECTOR_LINES,
  stock: NEST_STOCK_LINES,
  roomPlain: ROOM_LINES,
  roomStock: ROOM_STOCK_LINES,
  fill: fillCrowdLine,
  isShown: (text) => applyRules(text).state === "shown",
};

const sleepUntil = (at: number) =>
  new Promise((resolve) => setTimeout(resolve, Math.max(0, at - Date.now())));

// ── 설정 ────────────────────────────────────────────────────

type SettingsRow = { value: Partial<CrowdSettings> | null; updated_at: string };

export function toSettings(value: Partial<CrowdSettings> | null | undefined): CrowdSettings {
  return {
    ...(value ?? {}),
    on: value?.on === true,
    scale: clampScale(value?.scale),
  };
}

export async function readCrowdSettings(admin: Admin) {
  const { data, error } = await admin
    .from("app_settings")
    .select("value, updated_at")
    .eq("key", "crowd")
    .maybeSingle();
  if (error || !data) return null;
  const row = data as SettingsRow;
  return { settings: toSettings(row.value), updatedAt: row.updated_at };
}

// 읽은 때와 같으면 고쳐요(그사이 다른 곳이 고쳤으면 다시 읽어 합쳐요).
export async function updateCrowdSettings(
  admin: Admin,
  change: (s: CrowdSettings) => CrowdSettings | null,
): Promise<CrowdSettings | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const read = await readCrowdSettings(admin);
    if (!read) return null;
    const next = change(read.settings);
    if (!next) return null;
    const { data, error } = await admin
      .from("app_settings")
      .update({ value: next, updated_at: new Date().toISOString() })
      .eq("key", "crowd")
      .eq("updated_at", read.updatedAt)
      .select("key");
    if (error) return null;
    if (data && data.length > 0) return next;
  }
  return null;
}

function keepRecent(list: RecentChat[], now: number): RecentChat[] {
  return list
    .filter((c) => now - Date.parse(c.at) < ENGINE.feedMemoryMs)
    .slice(-400);
}

// ── 읽기 ────────────────────────────────────────────────────

// 가상 이용자와 닉네임은 함수가 살아 있는 동안 기억해요(300명, 바뀌지 않아요).
let crowdCache: { users: string[]; nickname: Map<string, string>; at: number } | null = null;

async function readCrowd(admin: Admin) {
  if (crowdCache && Date.now() - crowdCache.at < 30 * 60_000) return crowdCache;
  const { data, error } = await admin.from("crowd_users").select("user_id").order("user_id").limit(1000);
  if (error || !data) return null;
  const users = (data as { user_id: string }[]).map((r) => r.user_id);
  const nickname = new Map<string, string>();
  for (let i = 0; i < users.length; i += 100) {
    const { data: rows } = await admin
      .from("profiles")
      .select("id, nickname")
      .in("id", users.slice(i, i + 100));
    for (const r of (rows ?? []) as { id: string; nickname: string | null }[])
      if (r.nickname) nickname.set(r.id, r.nickname);
  }
  // 닉네임이 없는 계정은 쓰지 않아요.
  const ready = users.filter((u) => nickname.has(u));
  crowdCache = { users: ready, nickname, at: Date.now() };
  return crowdCache;
}

type NestRow = { id: number; opened_at: string; closes_at: string; closed_at: string | null };

async function readNests(admin: Admin, ids: number[] | null, nowIso: string): Promise<EngineNest[] | null> {
  let q = admin
    .from("nests")
    .select("id, opened_at, closes_at, closed_at")
    .is("closed_at", null)
    .gt("closes_at", nowIso)
    .order("id");
  if (ids) q = q.in("id", ids);
  const { data, error } = await q;
  if (error || !data) return null;
  const nests = data as NestRow[];
  if (nests.length === 0) return [];
  const nestIds = nests.map((n) => n.id);

  // 신호 건수(cases · up_count · down_count · none_count)는 읽지 않아요. 가상 투표는 신호를 보지 않아요.
  const [signals, sectors] = await Promise.all([
    admin.from("nest_signals").select("nest_id, stock_id").in("nest_id", nestIds).limit(5000),
    admin
      .from("nest_sectors")
      .select("nest_id, sort_no, sectors(name)")
      .in("nest_id", nestIds)
      .order("sort_no")
      .limit(1000),
  ]);
  const sig = (signals.data ?? []) as { nest_id: number; stock_id: string }[];
  const stockIds = [...new Set(sig.map((r) => r.stock_id))];
  const stockRows: { id: string; name: string; market_cap: number | string | null }[] = [];
  for (let i = 0; i < stockIds.length; i += 200) {
    const { data: rows } = await admin
      .from("stocks")
      .select("id, name, market_cap")
      .in("id", stockIds.slice(i, i + 200));
    stockRows.push(...((rows ?? []) as typeof stockRows));
  }
  const stockById = new Map(stockRows.map((s) => [s.id, s]));
  const sectorRows = (sectors.data ?? []) as unknown as {
    nest_id: number;
    sectors: { name: string } | { name: string }[] | null;
  }[];

  return nests.map((n) => ({
    id: n.id,
    openedAt: n.opened_at,
    closesAt: n.closes_at,
    stocks: sig
      .filter((r) => r.nest_id === n.id)
      .map((r) => stockById.get(r.stock_id))
      .filter((s): s is (typeof stockRows)[number] => Boolean(s))
      .map((s) => ({ id: s.id, name: s.name, marketCap: s.market_cap == null ? null : Number(s.market_cap) })),
    sectors: sectorRows
      .filter((r) => r.nest_id === n.id)
      .flatMap((r) => (Array.isArray(r.sectors) ? r.sectors : r.sectors ? [r.sectors] : []))
      .map((s) => s.name),
  }));
}

// ── 채팅 한 줄(실제 이용자와 같은 길) ──────────────────────────────

type PostChatRow =
  | { ok: false; code: string }
  | {
      ok: true;
      message: {
        id: number;
        nickname: string | null;
        shown_body: string | null;
        state: ChatLine["state"];
        created_at: string;
      };
      sanction: { kind: "mute" | "stop"; minutes: number | null } | null;
    };

type ChatOutcome =
  | { ok: true; id: number; state: ChatLine["state"]; createdAt: string; sanction: boolean }
  | { ok: false; code: string };

async function postCrowdChat(
  admin: Admin,
  nestId: number,
  userId: string,
  nickname: string,
  body: string,
): Promise<ChatOutcome> {
  const rules = applyRules(body);
  // 모델은 0.3초까지만 기다려요. 늦으면 규칙 결과만으로 가요(가상 채팅은 늦은 판정을 따로 적지 않아요).
  const answer: JudgeAnswer | null = judgeConfigured()
    ? await callJudge(judgeText(body, rules), JUDGE_WAIT_MS)
    : null;
  const { state, shownBody, points, reason, ruleHits } = verdict(rules, answer);
  const { data, error } = await admin.rpc("post_chat", {
    p_nest_id: nestId,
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
  if (error || !data) return { ok: false, code: "error" };
  const row = data as PostChatRow;
  if (!row.ok) return { ok: false, code: row.code };

  const line: ChatLine = {
    id: row.message.id,
    nickname: row.message.nickname,
    shownBody: row.message.shown_body,
    state: row.message.state,
    createdAt: row.message.created_at,
  };
  const channel = admin.channel(`nest:${nestId}`, { config: { private: true } });
  if (line.state !== "blocked")
    await channel.httpSend(CHANNEL_EVENTS.message, line).catch(() => undefined);
  if (row.sanction) {
    const event: SanctionEvent = { kind: row.sanction.kind, minutes: row.sanction.minutes };
    await channel.httpSend(CHANNEL_EVENTS.sanction, event).catch(() => undefined);
  }
  return {
    ok: true,
    id: line.id,
    state: line.state,
    createdAt: line.createdAt,
    sanction: Boolean(row.sanction),
  };
}

// ── 나머지 활동(crowd_* 함수) ─────────────────────────────────

type CrowdAnswer = { ok?: boolean; inserted?: number };

async function crowdRpc(admin: Admin, fn: string, row: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await admin.rpc(fn, { p_rows: [row] });
  return !error && Boolean((data as CrowdAnswer | null)?.ok) && ((data as CrowdAnswer).inserted ?? 0) > 0;
}

// ── 한 바퀴 ──────────────────────────────────────────────────

export type TickResult =
  | { ran: false; reason: "no_settings" | "off" | "already" | "no_crowd" | "no_nests_read" }
  | { ran: true; summary: TickSummary };

export async function runTick(admin: Admin): Promise<TickResult> {
  const now = Date.now();
  const minute = Math.floor(now / 60_000);
  const read = await readCrowdSettings(admin);
  if (!read) return { ran: false, reason: "no_settings" };
  if (!read.settings.on) return { ran: false, reason: "off" };
  if (read.settings.minute === minute) return { ran: false, reason: "already" };

  // 이 분을 맡아요(예약 실행이 두 번 와도 한 번만 돌게).
  const claimed = await updateCrowdSettings(admin, (s) =>
    s.on && s.minute !== minute ? { ...s, minute } : null,
  );
  if (!claimed) return { ran: false, reason: "already" };

  const crowd = await readCrowd(admin);
  if (!crowd || crowd.users.length < 2) return { ran: false, reason: "no_crowd" };
  const nests = await readNests(admin, null, new Date(now).toISOString());
  if (!nests) return { ran: false, reason: "no_nests_read" };

  const recent = keepRecent(claimed.recent ?? [], now);
  const actions = planTick({
    now,
    nests,
    users: crowd.users,
    recent,
    scale: claimed.scale,
    book: BOOK,
  });

  const summary: TickSummary = {
    at: new Date(now).toISOString(),
    nests: nests.length,
    chats: 0,
    hidden: 0,
    votes: 0,
    likes: 0,
    scraps: 0,
    feeds: 0,
    rooms: 0,
    stopped: {},
    errors: 0,
  };
  // 얼렸거나 닫힌 둥지는 이 바퀴의 남은 채팅을 멈춰요(얼린 동안 가상 이용자는 멈춰요, 기획서 4절).
  const paused = new Set<number>();
  const posted: RecentChat[] = [];

  await Promise.all(
    actions.map(async (a) => {
      await sleepUntil(a.at);
      try {
        await runAction(admin, a, crowd.nickname, summary, paused, posted);
      } catch {
        summary.errors += 1;
      }
    }),
  );

  await updateCrowdSettings(admin, (s) => ({
    ...s,
    recent: keepRecent([...(s.recent ?? []), ...posted], Date.now()),
    last: summary,
  }));
  return { ran: true, summary };
}

async function runAction(
  admin: Admin,
  a: EngineAction,
  nickname: Map<string, string>,
  summary: TickSummary,
  paused: Set<number>,
  posted: RecentChat[],
) {
  switch (a.kind) {
    case "chat": {
      if (paused.has(a.nestId)) return;
      const name = nickname.get(a.userId);
      if (!name) return;
      const out = await postCrowdChat(admin, a.nestId, a.userId, name, a.body);
      if (!out.ok) {
        summary.stopped[out.code] = (summary.stopped[out.code] ?? 0) + 1;
        if (out.code === "frozen" || out.code === "closed" || out.code === "no_nest") paused.add(a.nestId);
        if (out.code === "error") summary.errors += 1;
        return;
      }
      summary.chats += 1;
      if (out.state === "shown" || out.state === "partly_masked")
        posted.push({ id: out.id, nestId: a.nestId, userId: a.userId, at: out.createdAt });
      else summary.hidden += 1;
      return;
    }
    case "vote":
      if (await crowdRpc(admin, "crowd_vote", { nest_id: a.nestId, stock_id: a.stockId, user_id: a.userId, direction: a.direction }))
        summary.votes += 1;
      return;
    case "like":
      if (await crowdRpc(admin, "crowd_like", { nest_id: a.nestId, user_id: a.userId })) summary.likes += 1;
      return;
    case "scrap":
      if (await crowdRpc(admin, "crowd_scrap", { nest_id: a.nestId, user_id: a.userId })) summary.scraps += 1;
      return;
    case "feed":
      if (await crowdRpc(admin, "crowd_feed", { message_id: a.messageId, user_id: a.userId })) summary.feeds += 1;
      return;
    case "room":
      if (await crowdRpc(admin, "crowd_room_chat", { stock_id: a.stockId, user_id: a.userId, body: a.body }))
        summary.rooms += 1;
      return;
  }
}

// ── 폭주 장면 ────────────────────────────────────────────────

export type BurstResult =
  | { ok: false; code: "no_crowd" | "not_open" | "read_failed" }
  | { ok: true; summary: BurstSummary };

const BURST_FLAGGED = FLAGGED_LINES.filter((l) =>
  (BURST.flaggedKinds as readonly string[]).includes(l.kind),
).map((l) => l.text);

export async function runBurst(admin: Admin, nestId: number): Promise<BurstResult> {
  const now = Date.now();
  const crowd = await readCrowd(admin);
  if (!crowd || crowd.users.length < 2) return { ok: false, code: "no_crowd" };
  const nests = await readNests(admin, [nestId], new Date(now).toISOString());
  if (!nests) return { ok: false, code: "read_failed" };
  const nest = nests[0];
  if (!nest) return { ok: false, code: "not_open" };

  const chats = planBurst({
    now,
    nest,
    users: crowd.users,
    book: BOOK,
    repeatLines: BURST_REPEAT_LINES,
    flaggedLines: BURST_FLAGGED,
  });
  const summary: BurstSummary = {
    at: new Date(now).toISOString(),
    nestId,
    planned: chats.length,
    sent: 0,
    hidden: 0,
    sanctions: 0,
    frozen: false,
  };
  const posted: RecentChat[] = [];
  await Promise.all(
    chats.map(async (c) => {
      await sleepUntil(c.at);
      if (summary.frozen) return;
      const name = crowd.nickname.get(c.userId);
      if (!name) return;
      const out = await postCrowdChat(admin, c.nestId, c.userId, name, c.body).catch(
        () => ({ ok: false, code: "error" }) as const,
      );
      if (!out.ok) {
        if (out.code === "frozen") summary.frozen = true;
        return;
      }
      summary.sent += 1;
      if (out.sanction) summary.sanctions += 1;
      if (out.state === "shown" || out.state === "partly_masked")
        posted.push({ id: out.id, nestId, userId: c.userId, at: out.createdAt });
      else summary.hidden += 1;
    }),
  );
  // 얼렸는지는 DB에서 한 번 더 봐요(자동 얼리기는 10초마다 돌아요). 비밀 키에는 nest_freezes 읽기 권한이 없어서 결과에는 막힌 채팅으로만 알아요.
  await updateCrowdSettings(admin, (s) => ({
    ...s,
    recent: keepRecent([...(s.recent ?? []), ...posted], Date.now()),
    burst: summary,
  }));
  return { ok: true, summary };
}

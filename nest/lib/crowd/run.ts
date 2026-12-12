import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { applyRules, compact, REPEAT_WINDOW_MS } from "@/lib/keeper/rules";
import { keeperElection } from "@/lib/keeper/settings";
import type { SanctionKind } from "@/lib/chat-text";
import {
  callJudge,
  JUDGE_WAIT_MS,
  judgeConfigured,
  warmJudge,
  type JudgeAnswer,
} from "@/lib/keeper/judge";
import { judgeText, verdict } from "@/lib/keeper/verdict";
import { CHANNEL_EVENTS, type ChatLine, type SanctionEvent } from "@/lib/chat-types";
import {
  BURST_REPEAT_LINES,
  CROWD_FLAIRS,
  CROWD_TYPO_KEYS,
  EDIT_ADDONS,
  FLAGGED_LINES,
  NEST_CHAT_DID,
  NEST_CHAT_FELT,
  NEST_CHAT_OPENERS,
  NEST_CHAT_TAILS,
  NEST_CHAT_WHEN,
  NEST_BANMAL_LINES,
  NEST_CASUAL_LINES,
  NEST_LINES,
  NEST_SELF_LINES,
  NEST_THREADS,
  NEST_OPENING_LINES,
  NEST_OPENING_THREADS,
  NEST_NOT_EARLY,
  CROWD_SPAM_LINES,
  CROWD_SPAM_ONE_LINES,
  CROWD_SPAM_REPLIES,
  CROWD_TROLL_LINES,
  CROWD_TROLL_REPLIES,
  CROWD_FIGHTS,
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
  type HotRoom,
  type RecentChat,
} from "@/lib/crowd/engine";
import { HOST_ROOMS } from "@/lib/demo-community";
import { engineProfileOf } from "@/lib/crowd/personas";
import { CROWD_PERSONAS } from "@/lib/crowd/personas-data";

// 가상 이용자 활동 엔진(시연 커뮤니티 채우기 기획서 3 · 4절)을 실제로 돌려요. 서버(비밀 키)에서만 불러요.
// - 한 바퀴: /api/crowd/tick(Vercel 예약 실행, 1분마다)이 runTick을 불러요. 설정 'crowd'가 켜져 있을 때만 돌아요.
// - 폭주 장면: 운영자 화면 단추가 runBurst를 불러요(켜짐과 상관없이 그 둥지 한 번).
// - 채팅은 실제 이용자와 같은 길이에요: 둥지 지킴이 판정(규칙 → 모델) → post_chat()(문 앞 확인 · 벌점 · 조치) →
//   가린 뒤의 글만 채널 'nest:<id>'로. 그래서 가린 채팅 · 채팅 금지 · 채팅 정지 · 자동 얼리기가 지금 규칙대로 일어나요.
// - 투표 · 하트 · 모이 · 종목방 글은 DB 변경 36번의 crowd_* 함수로 넣어요(가상 이용자의 줄만, 같은 검사).
// - 12/10(DB 변경 37번): 들어와 있는 가상 이용자는 crowd_seen(), 고치기는 edit_chat()(판정을 다시 해요), 지우기는
//   crowd_delete_chat(), 하트 거두기는 crowd_unlike(). 닫힌 둥지의 하트도 바퀴마다 몇 개를 움직여요.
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
  feeds: number;
  rooms: number;
  /** 12/10: 들어와 있는 가상 이용자(둥지마다 더한 수) · 고친 글 · 지운 글 · 거둔 하트 */
  seen?: number;
  viewed?: number;
  edits?: number;
  deletes?: number;
  unlikes?: number;
  /** 말썽 장면에서 가상 이용자가 넣은 신고 수 */
  reports?: number;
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
  when: NEST_CHAT_WHEN,
  did: NEST_CHAT_DID,
  felt: NEST_CHAT_FELT,
  openers: NEST_CHAT_OPENERS,
  tails: NEST_CHAT_TAILS,
  editAddons: EDIT_ADDONS,
  // 12/10 오후(가안): 사람마다 말투 · 일상 글 · 오타 고치기 · 말썽 계정의 걸리는 글
  casual: NEST_CASUAL_LINES,
  flairs: CROWD_FLAIRS,
  typoKeys: CROWD_TYPO_KEYS,
  flagged: FLAGGED_LINES.map((l) => l.text),
  // 12/10 오후(가안): 말하는 방식(존댓말 · 반말 · 혼잣말)과 몇 명이 함께 나누는 대화
  banmal: NEST_BANMAL_LINES,
  self: NEST_SELF_LINES,
  threads: NEST_THREADS,
  opening: NEST_OPENING_LINES,
  openingThreads: NEST_OPENING_THREADS,
  notEarly: NEST_NOT_EARLY,
  // 12/10 오후(가안): 말썽 장면(도배 · 어그로 · 시비)
  spam: CROWD_SPAM_LINES,
  spamOne: CROWD_SPAM_ONE_LINES,
  spamReplies: CROWD_SPAM_REPLIES,
  troll: CROWD_TROLL_LINES,
  trollReplies: CROWD_TROLL_REPLIES,
  fights: CROWD_FIGHTS,
  // 12/10 오후(가안): 페르소나(관심 섹터 · 자주 들어오는 시각 · 말하는 방식의 몫). 목록이 비면 예전처럼 무작위
  profileOf: (userId) => engineProfileOf(CROWD_PERSONAS, userId),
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

// 가상 이용자는 함수가 살아 있는 동안 기억해요(300명, 바뀌지 않아요).
// 닉네임은 읽지 않아요. 비밀 키에는 profiles 읽기 권한이 없고, post_chat()이 프로필의 닉네임을 스스로 붙여요.
// 가상 이용자는 crowd_join()으로 모두 프로필이 있어요.
let crowdCache: { users: string[]; at: number } | null = null;

export async function readCrowd(admin: Admin) {
  if (crowdCache && Date.now() - crowdCache.at < 30 * 60_000) return crowdCache;
  const { data, error } = await admin.from("crowd_users").select("user_id").order("user_id").limit(1000);
  if (error || !data) return null;
  const users = (data as { user_id: string }[]).map((r) => r.user_id);
  crowdCache = { users, at: Date.now() };
  return crowdCache;
}

// 04 '실시간 인기 채팅방'의 종목방(12/10). 종목 이름 · 섹터는 DB stocks · sectors에서 읽어요(기억으로 적지 않아요).
// 못 읽으면 빈 목록이라 그 바퀴에는 04 방에 글을 넣지 않아요.
let hotRoomCache: { rooms: HotRoom[]; at: number } | null = null;

async function readHotRooms(admin: Admin): Promise<HotRoom[]> {
  if (hotRoomCache && Date.now() - hotRoomCache.at < 30 * 60_000) return hotRoomCache.rooms;
  const ids = HOST_ROOMS.map((r) => r.stockId);
  const { data, error } = await admin.from("stocks").select("id, name, sector_id").in("id", ids);
  if (error || !data) return [];
  const stocks = data as { id: string; name: string; sector_id: string | null }[];
  const sectorIds = [...new Set(stocks.map((s) => s.sector_id).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (sectorIds.length > 0) {
    const sec = await admin.from("sectors").select("id, name").in("id", sectorIds);
    for (const r of (sec.data ?? []) as { id: string; name: string }[]) names.set(r.id, r.name);
  }
  const byId = new Map(stocks.map((s) => [s.id, s]));
  const rooms = ids.flatMap((id) => {
    const s = byId.get(id);
    return s ? [{ id, name: s.name, sector: (s.sector_id && names.get(s.sector_id)) || null }] : [];
  });
  hotRoomCache = { rooms, at: Date.now() };
  return rooms;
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
      sanction: { kind: SanctionKind; minutes: number | null } | null;
    };

/** 이 바퀴에 보낸 글: 둥지 · 사람 · 글(compact) → 보낸 시각들 */
type SentLog = Map<string, number[]>;

type ChatOutcome =
  | { ok: true; id: number; state: ChatLine["state"]; createdAt: string; sanction: boolean }
  | { ok: false; code: string };

async function postCrowdChat(
  admin: Admin,
  nestId: number,
  userId: string,
  body: string,
  repeats = 0,
): Promise<ChatOutcome> {
  // 실제 채팅과 같은 판정(선거 기간 설정 포함, DB 변경 42번). 같은 글 되풀이는 이 바퀴에서 센 값을 넘겨요.
  const rules = applyRules(body, { election: await keeperElection(admin), repeats });
  // 모델은 0.3초까지만 기다려요. 늦으면 규칙 결과만으로 가요(가상 채팅은 늦은 판정을 따로 적지 않아요).
  const answer: JudgeAnswer | null = judgeConfigured()
    ? await callJudge(judgeText(body, rules), JUDGE_WAIT_MS)
    : null;
  const { state, shownBody, points, reason, ruleHits } = verdict(rules, answer);
  const { data, error } = await admin.rpc("post_chat", {
    p_nest_id: nestId,
    p_user_id: userId,
    // 프로필이 있으면 post_chat()은 이 값을 쓰지 않아요(가상 이용자는 모두 프로필이 있어요).
    p_nickname: "",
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

// 가상 이용자가 자기 글을 고쳐요: 새 글과 같은 판정 → edit_chat() → 가린 뒤의 글만 채널로('edit', 가려지면 'hide').
type EditChatRow =
  | { ok: false; code: string; sanction?: { kind: SanctionKind; minutes: number | null } | null }
  | {
      ok: true;
      message: {
        id: number;
        nickname: string | null;
        shown_body: string | null;
        state: ChatLine["state"];
        created_at: string;
        edited_at: string | null;
      };
      sanction: { kind: SanctionKind; minutes: number | null } | null;
    };

async function editCrowdChat(
  admin: Admin,
  nestId: number,
  messageId: number,
  userId: string,
  body: string,
): Promise<boolean> {
  const rules = applyRules(body, { election: await keeperElection(admin) });
  const answer: JudgeAnswer | null = judgeConfigured()
    ? await callJudge(judgeText(body, rules), JUDGE_WAIT_MS)
    : null;
  const v = verdict(rules, answer);
  const { data, error } = await admin.rpc("edit_chat", {
    p_message_id: messageId,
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
  if (error || !data) return false;
  const row = data as EditChatRow;
  const channel = admin.channel(`nest:${nestId}`, { config: { private: true } });
  if (row.sanction) {
    const event: SanctionEvent = { kind: row.sanction.kind, minutes: row.sanction.minutes };
    await channel.httpSend(CHANNEL_EVENTS.sanction, event).catch(() => undefined);
  }
  if (!row.ok) return false;
  const line: ChatLine = {
    id: row.message.id,
    nickname: row.message.nickname,
    shownBody: row.message.shown_body,
    state: row.message.state,
    createdAt: row.message.created_at,
    editedAt: row.message.edited_at,
  };
  if (line.state === "hidden")
    await channel.httpSend(CHANNEL_EVENTS.hide, { id: line.id }).catch(() => undefined);
  else await channel.httpSend(CHANNEL_EVENTS.edit, line).catch(() => undefined);
  return true;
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
  const hotRooms = await readHotRooms(admin);
  const actions = planTick({
    now,
    nests,
    users: crowd.users,
    recent,
    scale: claimed.scale,
    book: BOOK,
    hotRooms,
  });

  const summary: TickSummary = {
    at: new Date(now).toISOString(),
    nests: nests.length,
    chats: 0,
    hidden: 0,
    votes: 0,
    likes: 0,
    feeds: 0,
    rooms: 0,
    seen: 0,
    edits: 0,
    deletes: 0,
    unlikes: 0,
    stopped: {},
    errors: 0,
  };
  // 얼렸거나 닫힌 둥지는 이 바퀴의 남은 채팅을 멈춰요(얼린 동안 가상 이용자는 멈춰요, 기획서 4절).
  const paused = new Set<number>();
  // 말썽 장면 글이 한 번 못 올라간 둥지(이 바퀴의 남은 장면 글을 보내지 않아요)
  const sceneBroken = new Set<number>();
  const posted: RecentChat[] = [];
  const sent: SentLog = new Map();
  // 채팅 · 고치기가 있는 바퀴는 판정 함수를 먼저 깨우고, 깨어난 뒤에 판정을 불러요(쉬다가 처음 부르면 0.3초를 넘겨요).
  const judging = actions.some((a) => a.kind === "chat" || a.kind === "edit");
  const warm = judging ? warmJudge() : Promise.resolve();

  await Promise.all(
    actions.map(async (a) => {
      await sleepUntil(a.at);
      if (a.kind === "chat" || a.kind === "edit") await warm;
      try {
        await runAction(admin, a, summary, paused, posted, sent, sceneBroken);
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
  summary: TickSummary,
  paused: Set<number>,
  posted: RecentChat[],
  sent: SentLog,
  sceneBroken: Set<number> = new Set(),
) {
  switch (a.kind) {
    case "chat": {
      if (paused.has(a.nestId)) return;
      // 말썽 장면의 한 마디가 못 올라가면(말썽 계정이 채팅 금지 · 정지 중 등) 그 둥지의 남은 장면 글은 보내지 않아요.
      // 앞 마디 없이 '말 좀 곱게 하세요' 같은 답만 남지 않게요(12/11 석이 확인).
      if (a.quiet && sceneBroken.has(a.nestId)) return;
      // 같은 사람이 이 둥지에서 1분 안에 같은 글을 보낸 횟수(이 바퀴 안, 실제 채팅의 chat_page() 세기와 같은 뜻)
      const key = `${a.nestId}:${a.userId}:${compact(a.body)}`;
      const nowMs = Date.now();
      const before = (sent.get(key) ?? []).filter((t) => nowMs - t <= REPEAT_WINDOW_MS);
      const out = await postCrowdChat(admin, a.nestId, a.userId, a.body, before.length);
      if (a.quiet && (!out.ok || out.state === "blocked")) sceneBroken.add(a.nestId);
      if (!out.ok) {
        summary.stopped[out.code] = (summary.stopped[out.code] ?? 0) + 1;
        if (out.code === "frozen" || out.code === "closed" || out.code === "no_nest") paused.add(a.nestId);
        if (out.code === "error") summary.errors += 1;
        return;
      }
      summary.chats += 1;
      // 가려진 글은 화면에서 닉네임이 오지 않아 실제 채팅의 세기에서 빠져요. 같게 보이는 글만 세요.
      if (out.state !== "hidden" && out.state !== "blocked") sent.set(key, [...before, nowMs]);
      // 말썽 장면: 보이는 글이면 본 사람들이 신고해요(3명이면 5분 채팅 금지, DB 변경 29번).
      if (a.reportBy && a.reportBy.length > 0 && out.state === "shown") {
        const { data, error } = await admin.rpc("crowd_report", {
          p_rows: a.reportBy.map((u) => ({ message_id: out.id, user_id: u })),
        });
        if (!error) summary.reports = (summary.reports ?? 0) + Number((data as CrowdAnswer | null)?.inserted ?? 0);
      }
      if (a.quiet) {
        if (out.state !== "shown") summary.hidden += 1;
        return;
      }
      // 보통 글만 모이 · 고치기 · 지우기 대상으로 기억해요(말썽 계정의 일부 가린 글에는 모이를 주지 않게).
      if (out.state === "shown")
        posted.push({ id: out.id, nestId: a.nestId, userId: a.userId, at: out.createdAt, body: a.body });
      else summary.hidden += 1;
      return;
    }
    case "edit": {
      if (paused.has(a.nestId)) return;
      if (await editCrowdChat(admin, a.nestId, a.messageId, a.userId, a.body)) summary.edits = (summary.edits ?? 0) + 1;
      return;
    }
    case "delete": {
      const { data, error } = await admin.rpc("crowd_delete_chat", { p_message_id: a.messageId, p_user_id: a.userId });
      if (!error && (data as { ok?: boolean; already?: boolean } | null)?.ok && !(data as { already?: boolean }).already)
        summary.deletes = (summary.deletes ?? 0) + 1;
      return;
    }
    case "seen": {
      const { data, error } = await admin.rpc("crowd_seen", { p_nest_id: a.nestId, p_user_ids: a.userIds });
      if (!error) summary.seen = (summary.seen ?? 0) + Number(data ?? 0);
      return;
    }
    case "view": {
      // 들렀다 간 가상 이용자를 조회수에만 남겨요(DB 변경 52번 crowd_viewed). 52번 전이면 오류를 건너뛰어요
      const { data, error } = await admin.rpc("crowd_viewed", { p_nest_id: a.nestId, p_user_ids: a.userIds });
      if (!error) summary.viewed = (summary.viewed ?? 0) + Number(data ?? 0);
      return;
    }
    case "unlike": {
      const { data, error } = await admin.rpc("crowd_unlike", { p_nest_id: a.nestId, p_count: a.count });
      if (!error) summary.unlikes = (summary.unlikes ?? 0) + Number(data ?? 0);
      return;
    }
    case "vote":
      if (await crowdRpc(admin, "crowd_vote", { nest_id: a.nestId, stock_id: a.stockId, user_id: a.userId, direction: a.direction }))
        summary.votes += 1;
      return;
    case "like":
      if (await crowdRpc(admin, "crowd_like", { nest_id: a.nestId, user_id: a.userId })) summary.likes += 1;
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
  // 판정 함수를 먼저 깨워요(runTick과 같은 까닭).
  const warm = chats.length > 0 ? warmJudge() : Promise.resolve();
  await Promise.all(
    chats.map(async (c) => {
      await sleepUntil(c.at);
      await warm;
      if (summary.frozen) return;
      const out = await postCrowdChat(admin, c.nestId, c.userId, c.body).catch(
        () => ({ ok: false, code: "error" }) as const,
      );
      if (!out.ok) {
        if (out.code === "frozen") summary.frozen = true;
        return;
      }
      summary.sent += 1;
      if (out.sanction) summary.sanctions += 1;
      if (out.state === "shown" || out.state === "partly_masked")
        posted.push({ id: out.id, nestId, userId: c.userId, at: out.createdAt, body: c.body });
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

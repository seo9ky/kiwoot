"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toRoomInfo, toRoomLines, type RoomInfo, type RoomLine } from "@/lib/host-rooms";
import { DEMO_VIEW_RANK } from "@/lib/demo-community";
import { newerQuotes, toQuotes, withQuote, type Quote } from "@/lib/live-quotes";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 04 '실시간 인기 채팅방'과 영웅문S# 종목 채팅방이 가상 종목방 DB를 읽어요(12/10 석이 요청, lib/host-rooms.ts).
// 방 목록 · 열어 둔 채팅방 모두 3초마다(12/10 동동 요청: 밖에서 봐도 미리보기 채팅이 바로 바뀌게. 처음에는 방 목록 15초 · 채팅방 5초였어요) 다시 읽어요(간격은 가안). 탭이 가려져 있으면 쉬고, 다시 보이면 바로 읽어요.
// 못 읽으면(DB 연결 없음 · 함수 없음) null이라 화면은 lib/demo-community.ts의 값을 그대로 써요.

const INFO_MS = 3_000;
const LINES_MS = 3_000;
const QUOTES_MS = 10_000;
const PAGE = 50;
const TAIL = 8;
const TAIL_MS = 10_000;
const ROLL_MS = 3_000;

function usePoll<T>(key: string | null, ms: number, load: () => Promise<T | null>): T | null {
  const [value, setValue] = useState<{ key: string; v: T } | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    let busy = false;
    const run = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const v = await load();
        if (alive && v !== null) setValue({ key, v });
      } catch {
        // 못 읽으면 다음 번에 다시 해요.
      } finally {
        busy = false;
      }
    };
    void run();
    const timer = setInterval(run, ms);
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // load는 key가 같으면 같은 일을 해요.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms]);
  return value && value.key === key ? value.v : null;
}

// 종목방 '지금 참여중'(12/10 저녁 석이 요청, DB 변경 49번): 사람 수를 읽기 전에 서버(/api/rooms/presence)에
// 이 방들을 보내면, 서버가 그 분에 들어와 있는 가상 이용자를 DB에 남기고 stock_room_info()가 최근 2분 안의 사람을 세요.
// 방마다 30초에 한 번만 보내요(서버도 1분에 한 번만 남겨요). 못 보내도 사람 수는 읽어요.
const pinged = new Map<string, number>();
const PING_MS = 30_000;
export async function pingRoomPresence(ids: readonly string[]): Promise<void> {
  const now = Date.now();
  const todo = ids.filter((id) => now - (pinged.get(id) ?? 0) >= PING_MS).slice(0, 20);
  if (todo.length === 0) return;
  for (const id of todo) pinged.set(id, now);
  try {
    await fetch("/api/rooms/presence", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: todo }),
      keepalive: true,
    });
  } catch {
    // 다음 번에 다시 보내요.
  }
}

/** 종목 id마다 방 요약(지금 참여중 사람 수 · 가장 새 글). 못 읽으면 null */
export function useRoomInfo(ids: readonly string[]): Map<string, RoomInfo> | null {
  const key = ids.length > 0 ? ids.join(",") : null;
  return usePoll(key, INFO_MS, async () => {
    const db = getSupabaseBrowser();
    if (!db) return null;
    await pingRoomPresence(ids);
    const { data, error } = await db.rpc("stock_room_info", { p_stock_ids: ids });
    if (error) return null;
    const info = toRoomInfo(data);
    return info.size > 0 ? info : null;
  });
}

/** 열어 둔 종목방의 최근 글(옛 글부터). 못 읽으면 null */
export function useRoomLines(stockId: string | null): RoomLine[] | null {
  return usePoll(stockId, LINES_MS, async () => {
    const db = getSupabaseBrowser();
    if (!db || !stockId) return null;
    const { data, error } = await db.rpc("stock_room_page", { p_stock_id: stockId, p_limit: PAGE });
    if (error) return null;
    return toRoomLines(data);
  });
}

// 미리보기 줄을 넘기는 공용 시계(12/10 석이 요청): 화면의 모든 방이 같은 순간에 한 줄씩 넘어가요.
// 시계 시각을 ROLL_MS로 나눈 몫을 쓰고, 그 경계에 맞춰 한 번에 알려요. 탭이 가려져 있으면 쉬어요.
let rollTick = Math.floor(Date.now() / ROLL_MS);
const rollListeners = new Set<() => void>();
let rollTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRoll() {
  rollTimer = setTimeout(() => {
    if (document.visibilityState === "visible") {
      rollTick = Math.floor(Date.now() / ROLL_MS);
      for (const fn of rollListeners) fn();
    }
    scheduleRoll();
  }, ROLL_MS - (Date.now() % ROLL_MS) + 5);
}

function subscribeRoll(fn: () => void) {
  rollListeners.add(fn);
  if (!rollTimer) scheduleRoll();
  return () => {
    rollListeners.delete(fn);
    if (rollListeners.size === 0 && rollTimer) {
      clearTimeout(rollTimer);
      rollTimer = null;
    }
  };
}

function useRollTick(): number {
  return useSyncExternalStore(
    subscribeRoll,
    () => rollTick,
    () => 0,
  );
}

/**
 * 방 밖 미리보기에 흘려보낼 글(12/10 동동 요청, 가안): 그 방의 최근 글 TAIL줄(옛 글부터)을 10초마다 읽고,
 * 3초마다 한 줄씩 차례로 돌려 보여 줘요. 방 하나에 새 글이 1~2분에 한 줄이라 '가장 새 글'만 보이면 멈춘 것처럼 보여서예요.
 * 글은 DB에서 읽은 그대로이고 새로 만들지 않아요.
 * 모든 방이 공용 시계(useRollTick)로 같은 순간에 넘어가요(12/10 석이 요청, 전에는 방마다 시작을 늦춰 제각각이었어요).
 * 새로 읽은 글 묶음도 다음 넘김 때에야 화면에 들어가서, 읽은 때에 따로 바뀌지 않아요.
 * 못 읽거나 글이 없으면 null이라 화면은 원래 보여 주던 글(가장 새 글)을 그대로 써요.
 */
export function useRollingLine(stockId: string | null): RoomLine | null {
  const tail = usePoll(stockId ? `tail:${stockId}` : null, TAIL_MS, async () => {
    const db = getSupabaseBrowser();
    if (!db || !stockId) return null;
    const { data, error } = await db.rpc("stock_room_page", { p_stock_id: stockId, p_limit: TAIL });
    if (error) return null;
    const lines = toRoomLines(data);
    return lines && lines.length > 0 ? lines : null;
  });
  const tick = useRollTick();
  // 화면에 쓰는 글 묶음과 그 묶음을 받은 넘김. 넘김이 바뀔 때만 새로 읽은 묶음으로 바꿔요.
  const [shown, setShown] = useState<{ tail: RoomLine[]; base: number; tick: number } | null>(null);
  if (tail && (!shown || (shown.tick !== tick && shown.tail !== tail))) {
    setShown({ tail, base: shown?.base ?? tick, tick });
  } else if (shown && shown.tick !== tick) {
    setShown({ ...shown, tick });
  }
  if (!shown) return null;
  const list = shown.tail;
  // 가장 새 글에서 시작해 옛 글 쪽으로 한 바퀴 돌아요.
  return list[(list.length - 1 + Math.max(0, tick - shown.base)) % list.length];
}

// ── 키움 실시간 체결 받기(12/10 석이 요청) ──
// 석이 컴퓨터의 report/kiwoom/realtime.py가 키움 웹소켓(0B 주식체결)을 받아 1초에 한 번, 바뀐 종목만
// Supabase Realtime 공개 채널 'live-quotes'에 'quotes' 알림으로 보내요(로그인 없이 받음).
// 채널 하나를 화면 전체가 같이 써요(쓰는 곳이 없으면 닫음). 현재가는 받은 그대로예요.
// 등락률은 키움 값을 쓰지 않고 DB가 준 KRX 직전 종가로 맞춰요(12/11, lib/live-quotes.ts newerQuotes).
const QUOTE_CHANNEL = "live-quotes";
let pushed = new Map<string, Quote>();
const pushListeners = new Set<() => void>();
let pushChannel: { unsubscribe: () => unknown } | null = null;

function subscribePushed(fn: () => void): () => void {
  pushListeners.add(fn);
  if (!pushChannel) {
    const db = getSupabaseBrowser();
    if (db) {
      const channel = db.channel(QUOTE_CHANNEL);
      channel
        .on("broadcast", { event: "quotes" }, (msg: { payload?: { rows?: unknown } }) => {
          const rows = toQuotes(msg.payload?.rows);
          if (rows.size === 0) return;
          const next = new Map(pushed);
          for (const [id, q] of rows) next.set(id, q);
          pushed = next;
          for (const l of pushListeners) l();
        })
        .subscribe();
      pushChannel = channel;
    }
  }
  return () => {
    pushListeners.delete(fn);
    if (pushListeners.size === 0 && pushChannel) {
      void pushChannel.unsubscribe();
      pushChannel = null;
    }
  };
}

const NO_QUOTES = new Map<string, Quote>();

/**
 * 종목 id마다 키움 현재가와 KRX 직전 종가 기준 등락률(12/10 석이 요청, DB 변경 40번 live_quotes · 51번 live_quotes_krx, lib/live-quotes.ts).
 * 실시간 채널로 1초 안팎에 바뀌고(realtime.py가 돌 때), 10초마다 live_quotes_krx()로도 읽어요(새로 연 화면 · 채널이 끊겼을 때).
 * 두 값 가운데 받은 시각(quoted_at)이 늦은 쪽을 써요. 못 읽거나 한 줄도 없으면 null이라 화면은 시연용 값 그대로예요.
 */
export function useLiveQuotes(ids: readonly string[]): Map<string, Quote> | null {
  const key = ids.length > 0 ? ids.join(",") : null;
  const polled = usePoll(key, QUOTES_MS, async () => {
    const db = getSupabaseBrowser();
    if (!db) return null;
    const { data, error } = await db.rpc("live_quotes_krx", { p_stock_ids: ids });
    if (error) return null;
    const quotes = toQuotes(data);
    return quotes.size > 0 ? quotes : null;
  });
  const live = useSyncExternalStore(
    subscribePushed,
    () => pushed,
    () => NO_QUOTES,
  );
  return useMemo(() => newerQuotes(ids, polled, live), [ids, polled, live]);
}

const VIEW_RANK_IDS = DEMO_VIEW_RANK.map((r) => r.stockId);

/** 03 실시간조회순위 · 간편모드 랭킹 줄: 순서는 그대로, 값 · 등락률만 키움 현재가로(못 읽으면 시연용 값). */
export function useViewRank(): (typeof DEMO_VIEW_RANK)[number][] {
  const quotes = useLiveQuotes(VIEW_RANK_IDS);
  return DEMO_VIEW_RANK.map((r) => withQuote(r, quotes?.get(r.stockId)));
}

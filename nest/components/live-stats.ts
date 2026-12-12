"use client";

import { useEffect, useRef } from "react";
import { toLiveStats, type LiveStats } from "@/lib/live-stats";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 열린 둥지의 수를 10초마다 다시 읽어요(시연 커뮤니티 채우기 4절, 간격은 가안). DB 함수 nest_live_stats() 한 번에
// 하트 · 모이 · 채팅 수(스크랩 수도 오지만 12/12부터 쓰지 않아요), 내가 투표한 종목의 투표 결과, 최근 5분 안에 활동한 가상 이용자 수가 와요.
// 게시물(PostActions) · 종목 카드(SignalBoard) · 채팅 시트(ChatSheet)가 같은 둥지를 보면 읽기는 한 번만 가요.
// 탭이 가려져 있으면 쉬고, 다시 보이면 바로 한 번 읽어요(StoryLive.tsx의 StoryRefresh와 같은 모양).
// 함수가 없거나(DB 변경 36번 전) 못 읽으면 아무것도 보내지 않아요(화면은 예전 그대로).

const POLL_MS = 10_000;

/** at: 읽기를 시작한 시각(ms). 누른 뒤에 시작한 읽기만 믿을 때 써요. */
type Listener = (stats: LiveStats, at: number) => void;

type Entry = {
  listeners: Map<Listener, boolean>; // 값: 10초마다 읽기를 바라는지
  last: { stats: LiveStats; at: number } | null;
  timer: ReturnType<typeof setInterval> | null;
  busy: boolean;
};

const entries = new Map<number, Entry>();
let missing = false;

function onVisible() {
  if (document.visibilityState !== "visible") return;
  for (const [nestId, e] of entries) if (e.timer) void read(nestId, e);
}

async function read(nestId: number, e: Entry) {
  if (missing || e.busy || document.visibilityState !== "visible") return;
  const db = getSupabaseBrowser();
  if (!db) return;
  e.busy = true;
  const at = Date.now();
  try {
    const { data, error } = await db.rpc("nest_live_stats", {
      p_nest_id: nestId,
    });
    if (error) {
      if (error.code === "PGRST202" || error.code === "42883") {
        missing = true;
        for (const x of entries.values()) stopTimer(x);
      }
      return;
    }
    const stats = toLiveStats(data);
    if (!stats || stats.nestId !== nestId) return;
    e.last = { stats, at };
    for (const fn of [...e.listeners.keys()]) fn(stats, at);
  } catch {
    // 못 읽으면 다음 번에 다시 해요.
  } finally {
    e.busy = false;
  }
}

function stopTimer(e: Entry) {
  if (e.timer) clearInterval(e.timer);
  e.timer = null;
}

function subscribe(nestId: number, fn: Listener, poll: boolean): () => void {
  let e = entries.get(nestId);
  const fresh = !e;
  if (!e) {
    e = { listeners: new Map(), last: null, timer: null, busy: false };
    entries.set(nestId, e);
    if (entries.size === 1)
      document.addEventListener("visibilitychange", onVisible);
  }
  const entry = e;
  entry.listeners.set(fn, poll);
  if (fresh) void read(nestId, entry);
  else if (entry.last) {
    const { stats, at } = entry.last;
    queueMicrotask(() => {
      if (entry.listeners.has(fn)) fn(stats, at);
    });
  }
  if (poll && !entry.timer && !missing)
    entry.timer = setInterval(() => void read(nestId, entry), POLL_MS);

  return () => {
    entry.listeners.delete(fn);
    if (![...entry.listeners.values()].some(Boolean)) stopTimer(entry);
    if (entry.listeners.size === 0 && entries.get(nestId) === entry) {
      entries.delete(nestId);
      if (entries.size === 0)
        document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

// poll: 열린 둥지면 true(10초마다). false면 처음 한 번만 읽어요(닫힌 둥지의 하트 수처럼).
// onStats는 읽을 때마다 불려요(그리는 중이 아니라 읽기가 끝난 뒤라 그 안에서 상태를 바꿔도 돼요).
export function useLiveStats(
  nestId: number,
  poll: boolean,
  onStats: Listener,
  enabled = true,
) {
  const cb = useRef(onStats);
  useEffect(() => {
    cb.current = onStats;
  });
  useEffect(() => {
    if (!enabled) return;
    return subscribe(nestId, (s, at) => cb.current(s, at), poll);
  }, [nestId, poll, enabled]);
}

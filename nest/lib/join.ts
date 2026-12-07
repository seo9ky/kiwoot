"use client";

import { getSupabaseBrowser } from "./supabase-browser";
import { isFaceKey } from "./room";

// 커뮤니티 가입 상태(12/7, DB 변경 26번 my_join()).
// null은 '모름'(DB 연결 없음 · 26번 전 · 읽기 실패)이라 가입 화면으로 보내지 않아요.
export type JoinState = { joined: boolean; nickname: string | null; avatar: string | null };

let pending: Promise<JoinState | null> | null = null;

export function joinState(): Promise<JoinState | null> {
  if (!pending) {
    pending = read().finally(() => {
      // 가입을 마치거나 다른 화면에서 바뀔 수 있어 잠깐만 기억해요.
      setTimeout(() => (pending = null), 2000);
    });
  }
  return pending;
}

async function read(): Promise<JoinState | null> {
  const db = getSupabaseBrowser();
  if (!db) return null;
  try {
    const { data } = await db.auth.getSession();
    if (!data.session) return { joined: false, nickname: null, avatar: null };
    const res = await db.rpc("my_join");
    if (res.error || !res.data) return null;
    const row = res.data as { joined?: boolean; nickname?: string | null; avatar?: string | null };
    return {
      joined: row.joined === true,
      nickname: typeof row.nickname === "string" ? row.nickname : null,
      avatar: isFaceKey(row.avatar) ? row.avatar : null,
    };
  } catch {
    return null;
  }
}

export function forgetJoinState() {
  pending = null;
}

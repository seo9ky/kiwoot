"use client";

import { useSyncExternalStore } from "react";
import { getSupabaseBrowser } from "./supabase-browser";
import { isFaceKey } from "./room";
import { storageGet, storageSet } from "./safe-storage";

// 채팅 줄 얼굴(12/7): 가입할 때 고른 그림을 닉네임으로 찾아 둬요(DB 변경 26번 profile_avatars()).
// 화면 여러 곳이 같은 닉네임을 물어도 한 번만 묻고, 모아서 한 번에 물어요.
// 고른 그림이 없거나 26번 전이면 null이라 화면은 닉네임으로 골라요(avatarFor).
const cache = new Map<string, string | null>();
const waiting = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let version = 0;

const MY_AVATAR_KEY = "kiwoot-avatar";

function notify() {
  version += 1;
  for (const l of listeners) l();
}

async function flush() {
  timer = null;
  const names = [...waiting].slice(0, 200);
  for (const n of names) waiting.delete(n);
  if (waiting.size > 0) timer = setTimeout(flush, 0);
  const db = getSupabaseBrowser();
  if (!db || names.length === 0) {
    for (const n of names) cache.set(n, null);
    notify();
    return;
  }
  const { data, error } = await db.rpc("profile_avatars", { p_nicknames: names });
  for (const n of names) cache.set(n, null);
  if (!error && Array.isArray(data)) {
    for (const row of data as { nickname: string; avatar: string | null }[])
      if (isFaceKey(row.avatar)) cache.set(row.nickname, row.avatar);
  }
  notify();
}

function want(nickname: string) {
  if (!nickname || cache.has(nickname) || waiting.has(nickname)) return;
  waiting.add(nickname);
  if (!timer) timer = setTimeout(flush, 30);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// 고른 그림 이름(face-NN) 또는 null.
export function useChosenAvatar(nickname: string | null | undefined): string | null {
  useSyncExternalStore(subscribe, () => version, () => 0);
  if (!nickname) return null;
  if (!cache.has(nickname)) {
    want(nickname);
    return null;
  }
  return cache.get(nickname) ?? null;
}

// 가입을 마친 이 브라우저의 내 그림. 다른 사람 화면은 DB에서 읽어요.
export function rememberMyAvatar(nickname: string, key: string) {
  storageSet(MY_AVATAR_KEY, key);
  cache.set(nickname, key);
  notify();
}

export function myAvatar(): string | null {
  const v = storageGet(MY_AVATAR_KEY);
  return isFaceKey(v) ? v : null;
}

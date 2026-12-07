"use client";

import { storageGet, storageSet } from "./safe-storage";

// 채팅과 투표가 같이 쓰는 닉네임(이 브라우저에 저장).
// - 확정(kiwoot-nickname): DB 프로필이 된 이름. 첫 채팅·첫 투표 뒤에 잠겨요.
// - 초안(kiwoot-nickname-draft): 프로필이 생기기 전 입력창에 보이는 이름. 들어올 때마다 새로 뽑지 않게 남겨요.
// 프로필은 서버가 둥지 지킴이 규칙으로 닉네임을 본 뒤에 만들어요(prepareProfile, sendChat).
const NICK_KEY = "kiwoot-nickname";
const DRAFT_KEY = "kiwoot-nickname-draft";

export function savedNickname(): string | null {
  return storageGet(NICK_KEY);
}

export function saveNickname(nickname: string): void {
  storageSet(NICK_KEY, nickname);
}

export function defaultNickname(): string {
  return `둥지새${Math.floor(1000 + Math.random() * 9000)}`;
}

// 프로필 전 입력창 이름. 처음이면 하나 뽑아 남겨요.
export function draftNickname(): string {
  const saved = storageGet(DRAFT_KEY);
  if (saved) return saved;
  const made = defaultNickname();
  storageSet(DRAFT_KEY, made);
  return made;
}

export function saveDraftNickname(nickname: string): void {
  storageSet(DRAFT_KEY, nickname);
}

// 프로필을 만들 때 보낼 이름: 확정 이름이 있으면 그것, 없으면 초안.
export function nicknameForProfile(): string {
  return savedNickname() ?? draftNickname();
}

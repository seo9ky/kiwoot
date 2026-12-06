"use client";

// 채팅과 투표가 같이 쓰는 닉네임(이 브라우저에 저장). 처음 참여할 때 이 이름으로 프로필이 생겨요.
const NICK_KEY = "kiwoot-nickname";

export function savedNickname(): string | null {
  return window.localStorage.getItem(NICK_KEY);
}

export function defaultNickname(): string {
  return `둥지새${Math.floor(1000 + Math.random() * 9000)}`;
}

export function saveNickname(nickname: string): void {
  window.localStorage.setItem(NICK_KEY, nickname);
}

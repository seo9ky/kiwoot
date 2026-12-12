import { storageGet, storageSet } from "./safe-storage";

// 이 브라우저에만 남기는 표시(DB에 쓰지 않아요). 브라우저에서만 불러요.
// - 참여: 이 브라우저에서 투표하거나 채팅을 쓰거나 모이를 준 둥지(피그마 09 '참여한 둥지만')
// 저장소를 막아 둔 브라우저에서도 화면은 멈추지 않아요(lib/safe-storage.ts). 그때는 표시가 남지 않아요.
// 스크랩(kiwoot-scrap)은 12/12 석이 요청으로 뺐어요. 08 '좋아요한 둥지만'은 DB의 내 하트로 골라요(BoardParts).
const JOINED_KEY = "kiwoot-joined";
const MAX = 200; // 키마다 최근 200개까지

function read(key: string): number[] {
  try {
    const raw = JSON.parse(storageGet(key) ?? "[]");
    return Array.isArray(raw)
      ? raw
          .filter((n): n is number => Number.isInteger(n) && n > 0)
          .slice(-MAX)
      : [];
  } catch {
    return [];
  }
}

function write(key: string, ids: number[]) {
  storageSet(key, JSON.stringify(ids.slice(-MAX)));
}

export function readJoined(): number[] {
  return read(JOINED_KEY);
}

export function markJoined(nestId: number) {
  const list = read(JOINED_KEY);
  if (!list.includes(nestId)) write(JOINED_KEY, [...list, nestId]);
}

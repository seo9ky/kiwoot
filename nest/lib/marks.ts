import { storageGet, storageSet } from "./safe-storage";

// 이 브라우저에만 남기는 표시(DB에 쓰지 않아요). 브라우저에서만 불러요.
// - 스크랩: 08 카드의 책갈피(12/8 전에는 알)를 눌러 둔 둥지(피그마 09 '스크랩한 둥지만' · 13)
// - 참여: 이 브라우저에서 투표하거나 채팅을 쓰거나 모이를 준 둥지(피그마 09 '참여한 둥지만')
// 저장소를 막아 둔 브라우저에서도 화면은 멈추지 않아요(lib/safe-storage.ts). 그때는 표시가 남지 않아요.
const SCRAP_KEY = "kiwoot-scrap";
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

export function readScraps(): number[] {
  return read(SCRAP_KEY);
}

// 스크랩 넣기 · 빼기. 화면에 있는 목록(current)에서 바꿔 저장해요.
// 저장소를 못 쓰는 브라우저에서도 이번에 누른 것까지 화면에 남아요.
export function setScrap(
  current: Iterable<number>,
  nestId: number,
  on: boolean,
): number[] {
  const rest = [...current].filter((id) => id !== nestId);
  const next = (on ? [...rest, nestId] : rest).slice(-MAX);
  write(SCRAP_KEY, next);
  return next;
}

export function readJoined(): number[] {
  return read(JOINED_KEY);
}

export function markJoined(nestId: number) {
  const list = read(JOINED_KEY);
  if (!list.includes(nestId)) write(JOINED_KEY, [...list, nestId]);
}

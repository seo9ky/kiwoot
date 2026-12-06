// 이 브라우저에만 남기는 표시(DB에 쓰지 않아요). 브라우저에서만 불러요.
// - 스크랩: 08 카드의 알을 눌러 둔 둥지(피그마 09 '스크랩한 둥지만' · 13)
// - 참여: 이 브라우저에서 채팅을 쓰거나 투표한 둥지(피그마 09 '참여한 둥지만')
const SCRAP_KEY = "kiwoot-scrap";
const JOINED_KEY = "kiwoot-joined";
const MAX = 200;

function read(key: string): number[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((n): n is number => Number.isInteger(n) && n > 0)
      : [];
  } catch {
    return [];
  }
}

function write(key: string, ids: number[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids.slice(-MAX)));
  } catch {
    // 저장소가 막힌 브라우저면 표시만 남지 않아요.
  }
}

export function readScraps(): number[] {
  return read(SCRAP_KEY);
}

export function setScrap(nestId: number, on: boolean): number[] {
  const rest = read(SCRAP_KEY).filter((id) => id !== nestId);
  const next = on ? [...rest, nestId] : rest;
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

import { storageGet, storageSet } from "./safe-storage";

// 이 브라우저에만 남기는 표시(DB에 쓰지 않아요). 브라우저에서만 불러요.
// - 스크랩: 08 카드의 책갈피(12/8 전에는 알)를 눌러 둔 둥지(피그마 09 '스크랩한 둥지만' · 13)
// - 참여: 이 브라우저에서 투표하거나 채팅을 쓰거나 모이를 준 둥지(피그마 09 '참여한 둥지만')
// 저장소를 막아 둔 브라우저에서도 화면은 멈추지 않아요(lib/safe-storage.ts). 그때는 표시가 남지 않아요.
export const SCRAP_KEY = "kiwoot-scrap";
// 둥지 스크랩을 누른 시각(둥지 번호 → ISO). 프로필 홈 '최근활동'이 줄을 세울 때 읽어요(12/9 동동 요청, lib/host-posts.ts).
export const SCRAP_AT_KEY = "kiwoot-scrap-at";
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
  // 누른 시각도 같이 남겨요. 목록에 없는 둥지의 시각은 지워요.
  try {
    const old = JSON.parse(storageGet(SCRAP_AT_KEY) ?? "{}") as Record<string, unknown>;
    const times: Record<string, unknown> = {};
    for (const id of next) times[id] = id === nestId ? new Date().toISOString() : old?.[id];
    storageSet(SCRAP_AT_KEY, JSON.stringify(times));
  } catch {
    // 시각을 못 남겨도 스크랩은 그대로예요.
  }
  return next;
}

export function readJoined(): number[] {
  return read(JOINED_KEY);
}

export function markJoined(nestId: number) {
  const list = read(JOINED_KEY);
  if (!list.includes(nestId)) write(JOINED_KEY, [...list, nestId]);
}

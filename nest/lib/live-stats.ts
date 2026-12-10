// 열린 둥지의 수를 다시 읽은 값(nest_live_stats, DB 변경 36번)과 남의 조치 안내 줄(nest_sanction_notes)을
// 화면이 쓰는 모양으로 바꿔요. 순수 함수만 둬요(시험: live-stats.test.mjs). 숫자는 DB가 센 값만 넣어요.
// 타입만 가져와요(node 시험이 확장자 없는 경로를 못 읽어서).
import type { TallyRow } from "./tally";
import type { SanctionKind } from "./chat-text";

// chat-text.ts의 toSanctionKind와 같아요(값을 가져오면 node 시험이 경로를 못 읽어서 여기에 둬요).
const KINDS: readonly SanctionKind[] = ["mute", "stop", "week", "suspend", "ban"];
function toSanctionKind(value: unknown): SanctionKind {
  return KINDS.includes(value as SanctionKind) ? (value as SanctionKind) : "mute";
}

export type LiveStats = {
  nestId: number;
  closed: boolean;
  likes: number;
  liked: boolean;
  scraps: number;
  scrapped: boolean;
  chats: number;
  feeds: number;
  crowdRecent: number; // 최근 5분 안에 이 둥지에서 활동한 가상 이용자 수
  tally: TallyRow[]; // vote_tally와 같은 줄(열린 둥지는 내가 투표한 종목만)
};

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}

// DB 답(jsonb)을 읽어요. 모양이 다르면 null(화면은 예전 그대로).
export function toLiveStats(data: unknown): LiveStats | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const nestId = num(d.nest_id);
  const likes = num(d.likes);
  const scraps = num(d.scraps);
  const chats = num(d.chats);
  const feeds = num(d.feeds);
  const crowdRecent = num(d.crowd_recent);
  if (
    nestId === null ||
    likes === null ||
    scraps === null ||
    chats === null ||
    feeds === null ||
    crowdRecent === null
  )
    return null;
  const tally: TallyRow[] = [];
  for (const r of Array.isArray(d.tally) ? d.tally : []) {
    const row = r as Record<string, unknown>;
    if (typeof row?.stock_id !== "string") continue;
    const up = num(row.up);
    const down = num(row.down);
    if (up === null || down === null) continue;
    tally.push({
      stockId: row.stock_id,
      mine: row.mine === "up" || row.mine === "down" ? row.mine : null,
      up,
      down,
      held: num(row.held) ?? 0,
    });
  }
  return {
    nestId,
    closed: d.closed === true,
    likes,
    liked: d.liked === true,
    scraps,
    scrapped: d.scrapped === true,
    chats,
    feeds,
    crowdRecent,
    tally,
  };
}

// 다시 읽은 투표 결과를 종목 카드의 표에 더해요. 열린 둥지는 내가 투표한 종목만 바꿔요
// (투표하기 전에 남의 표를 보여 주지 않는 원칙. DB도 그렇게 돌려주지만 화면에서 한 번 더 막아요).
// 다시 읽은 답에 없는 종목은 그대로 둬요.
export type LiveTally = Omit<TallyRow, "stockId">;

export function mergeLiveTally(
  prev: Record<string, LiveTally>,
  rows: readonly TallyRow[],
  open: boolean,
): Record<string, LiveTally> {
  let next: Record<string, LiveTally> | null = null;
  for (const { stockId, ...t } of rows) {
    if (open && t.mine === null) continue;
    const old = prev[stockId];
    if (
      old &&
      old.mine === t.mine &&
      old.up === t.up &&
      old.down === t.down &&
      old.held === t.held
    )
      continue;
    next ??= { ...prev };
    next[stockId] = t;
  }
  return next ?? prev;
}

// 열린 둥지 머리의 사람 수 = 지금 들어와 있는 사람(Presence) + 최근 5분 안에 활동한 가상 이용자.
// 가상 이용자는 Presence에 들어오지 않아서 겹치지 않아요. 들어와 있는 사람 수를 모르면 빼요(null).
export function livePeople(
  here: number | null,
  crowdRecent: number | null,
): number | null {
  if (here === null) return null;
  return here + (crowdRecent ?? 0);
}

// 남이 받은 조치 안내 줄 한 개(nest_sanction_notes의 줄). 닉네임 · 원문 · 벌점은 오지 않아요.
export type PastSanction = {
  id: number;
  kind: SanctionKind;
  minutes: number | null;
  startsAt: string;
  byReports: boolean;
  hits: string[];
  mine: boolean;
};

export function toPastSanctions(data: unknown): PastSanction[] {
  const out: PastSanction[] = [];
  for (const r of Array.isArray(data) ? data : []) {
    const row = r as Record<string, unknown>;
    const id = num(row?.id);
    if (id === null || typeof row.starts_at !== "string") continue;
    if (!Number.isFinite(Date.parse(row.starts_at))) continue;
    out.push({
      id,
      kind: toSanctionKind(row.kind),
      minutes: num(row.minutes),
      startsAt: row.starts_at,
      byReports: row.by_reports === true,
      hits: Array.isArray(row.hits)
        ? row.hits.filter((h): h is string => typeof h === "string")
        : [],
      mine: row.mine === true,
    });
  }
  // 같은 번호는 한 줄만, 시각 순서로
  const seen = new Set<number>();
  return out
    .filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)))
    .sort(
      (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id - b.id,
    );
}

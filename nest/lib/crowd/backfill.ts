// 닫힌 둥지 · 종목방 채우기 계획(시연 커뮤니티 채우기 기획서 5 · 7절, 12/9 석이가 정함).
//
// 순수 함수만 둬요. DB를 읽고 쓰는 일은 scripts/crowd-backfill.mjs가 해요.
// 이 파일에는 런타임 import가 없어요(node 시험과 Next가 같이 읽게). 문장 묶음(lib/crowd/lines.ts)과
// 둥지 지킴이 판정(lib/keeper/rules.ts)은 부르는 쪽이 넘겨요.
//
// 지키는 것
// - 같은 둥지는 늘 같은 계획이에요. 둥지 번호가 씨앗이에요. 종목방은 종목 id가 씨앗이고, 시각만 돌리는 때(now)를 따라요.
// - 투표 · 하트 · 스크랩 · 채팅 · 모이의 시각은 모두 그 둥지가 열린 때와 닫힌 때 사이예요. 마감 뒤에 들어온 표가 생기지 않아요.
// - 가상 투표는 신호(상승 · 하락 건수)를 읽지 않아요. 종목은 id · 이름 · 시가총액만 받아요
//   (루트 CLAUDE.md 4절 '투표 결과는 신호 계산에 쓰지 않아요. 둘은 서로 읽지 않아요'). 오른다 · 내린다 비율은 종목마다 무작위예요.
// - 채팅 글은 문장 묶음의 보통 글에 이름을 넣은 뒤 둥지 지킴이 규칙을 그대로 통과한(shown) 글만 써요.
//   걸리는 글 · 폭주 장면 글은 쓰지 않아요. 닫힌 둥지의 채팅은 화면에 보이지 않고(DB 변경 31번) 참여자 수 · 모이 수의 근거예요.
// - 모이는 가상 이용자의 글에, 자기 글이 아닌 것에만 줘요(실제 이용자의 글에는 주지 않아요. DB crowd_feed()도 막아요).
// - 양은 모두 가안이에요(BACKFILL). 리허설에서 보며 고쳐요.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const BACKFILL = {
  /** 최근 둥지일수록 많이(기획서 5절): 이 날(발표일)에서 멀수록 줄여요. 고정 날짜라 다시 돌려도 같아요 */
  refTime: Date.parse("2026-12-11T00:00:00+09:00"),
  /** 이 날수만큼 지난 둥지가 가장 조용해요 */
  recencyDays: 300,
  /** 가장 오래된 둥지의 열기(가장 최근 둥지 = 1) */
  heatFloor: 0.3,
  /** 둥지에 들른 가상 이용자 수(24시간 다 열린 둥지 기준). 투표 · 채팅 · 모이는 이 사람들 가운데서 해요 */
  audience: [20, 150] as const,
  /** 종목마다 투표 수의 위 끝(기획서 5절 0~60). 시가총액 k번째(0부터) 종목의 몫은 voteDecay / (voteDecay + k) */
  voteMax: 60,
  voteDecay: 3,
  /** 둥지마다 하트 · 스크랩 수의 위 끝(기획서 5절 0~80 · 0~30) */
  heartMax: 80,
  scrapMax: 30,
  /** 들른 사람 가운데 채팅한 사람의 몫 · 한 사람의 채팅 줄 수 위 끝 */
  chatterShare: [0.35, 0.6] as const,
  chatLinesMax: 6,
  /** 채팅 가운데 모이를 받은 글의 몫(가장 오래된 둥지 → 가장 최근 둥지) · 한 글의 모이 위 끝(기획서 4절 '1~5개') */
  feedShare: [0.2, 0.45] as const,
  feedMax: 5,
  /** 채팅 가운데 종목 이름 · 섹터 이름이 든 글의 몫(기획서 4절 '약 30%') */
  stockShare: 0.25,
  sectorShare: 0.2,
  /** 종목 이름 자리에 넣는 종목: 시가총액 위에서 몇 개 */
  talkStocks: 6,
  /** 이보다 짧게 열렸던 둥지는 채우지 않아요(열자마자 닫은 확인용 둥지) */
  minOpenMs: 10 * 60_000,
  /** 종목방: 종목마다 줄 수(기획서 7절 20~40) · 돌리는 때로부터 몇 시간 안에 */
  roomLines: [20, 40] as const,
  /** 04 '실시간 인기 채팅방'의 종목방(lib/demo-community.ts의 HOST_ROOMS) 줄 수(12/10, 글 묶음이 다 쓰이면 거기까지) */
  hostRoomLines: [40, 60] as const,
  roomHours: 48,
  /** 한 번에 넣는 줄 수(DB crowd_* 함수의 한도) */
  batch: 1000,
  /** 표 채우기(12/10 석이 요청, 가안): 닫힌 둥지에서 보이는 표(오른다 + 내린다)가 이보다 적은 종목에 표를 더해요 */
  topUpBelow: 3,
  /** 표 채우기로 맞추는 종목의 표 수(시가총액 k번째 종목의 위 끝은 lo + (hi - lo) · topUpDecay / (topUpDecay + k)) */
  topUpVotes: [5, 25] as const,
  topUpDecay: 10,
} as const;

// ── 씨앗과 무작위 ─────────────────────────────────────────────

// 씨앗이 같으면 늘 같은 수열(mulberry32).
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 글을 씨앗 수로(FNV-1a 32비트).
function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

type Rand = () => number;

const between = (rand: Rand, lo: number, hi: number) => lo + (hi - lo) * rand();
const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

function shuffled<T>(list: readonly T[], rand: Rand): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 다 쓰기 전에는 되풀이하지 않고 꺼내요. 다 쓰면 다시 섞어요.
function drawer<T>(items: readonly T[], rand: Rand): (() => T) | null {
  if (items.length === 0) return null;
  let bag: T[] = [];
  return () => {
    if (bag.length === 0) bag = shuffled(items, rand);
    return bag.pop() as T;
  };
}

// 1부터 세고, 무작위 수가 p보다 작은 동안 하나씩 더해요(평균 1/(1-p)), 위 끝 max.
function geometric(rand: Rand, p: number, max: number): number {
  let n = 1;
  while (n < max && rand() < p) n++;
  return n;
}

// ── 넘겨받는 것 ──────────────────────────────────────────────

export type CrowdFill = (
  template: string,
  slots: { sector?: string | null; stock?: string | null },
) => string | null;

/** 둥지 채팅 문장(lib/crowd/lines.ts)과 판정. isShown은 둥지 지킴이 규칙을 그대로 통과하면 true */
export type NestLineBook = {
  plain: readonly string[];
  sector: readonly string[];
  stock: readonly string[];
  fill: CrowdFill;
  isShown: (text: string) => boolean;
};

/** 종목방 문장과 판정 */
export type RoomLineBook = {
  plain: readonly string[];
  stock: readonly string[];
  fill: CrowdFill;
  isShown: (text: string) => boolean;
};

/** 둥지의 종목 한 줄. 신호 건수는 받지 않아요(위 '지키는 것') */
export type BackfillStock = { id: string; name: string; marketCap: number | null };

export type BackfillNest = {
  id: number;
  openedAt: string;
  /** 닫힌 때: least(closes_at, closed_at) */
  endsAt: string;
  stocks: readonly BackfillStock[];
  /** 섹터 이름(둥지의 섹터 순서) */
  sectors: readonly string[];
};

export type VoteRow = { nest_id: number; stock_id: string; user_id: string; direction: "up" | "down"; at: string };
export type PastChatRow = { nest_id: number; user_id: string; body: string; at: string };
/** chat: chats 안의 순번. 넣은 뒤 받은 채팅 번호로 바꿔 crowd_feed에 넘겨요 */
export type FeedPlan = { chat: number; user_id: string; at: string };
export type MarkRow = { nest_id: number; user_id: string; at: string };

export type NestPlan = {
  nestId: number;
  heat: number;
  audience: number;
  votes: VoteRow[];
  chats: PastChatRow[];
  feeds: FeedPlan[];
  likes: MarkRow[];
  scraps: MarkRow[];
};

// ── 닫힌 둥지 ────────────────────────────────────────────────

/** 시가총액이 큰 순서(없으면 뒤), 같으면 id 순서 */
export function byMarketCap(stocks: readonly BackfillStock[]): BackfillStock[] {
  return stocks.slice().sort((a, b) => {
    const ca = a.marketCap ?? -1;
    const cb = b.marketCap ?? -1;
    if (ca !== cb) return cb - ca;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function unique(texts: (string | null)[], isShown: (text: string) => boolean): string[] {
  return [...new Set(texts.filter((t): t is string => t !== null && t.length > 0 && isShown(t)))];
}

/** 닫힌 둥지 하나의 계획. users는 가상 이용자 id(늘 같은 순서로 넘겨요) */
export function planNest(nest: BackfillNest, users: readonly string[], book: NestLineBook): NestPlan {
  const rand = seeded(seedOf(`nest:${nest.id}`));
  const start = Date.parse(nest.openedAt);
  const end = Date.parse(nest.endsAt);
  const span = end - start;
  const plan: NestPlan = {
    nestId: nest.id,
    heat: 0,
    audience: 0,
    votes: [],
    chats: [],
    feeds: [],
    likes: [],
    scraps: [],
  };
  if (!(span >= BACKFILL.minOpenMs) || users.length < 2) return plan;

  // 열기: 최근 둥지일수록 크고, 둥지마다 조금씩 달라요. 24시간보다 짧게 열렸으면 그만큼 줄여요.
  const recency = clamp(1 - (BACKFILL.refTime - start) / (BACKFILL.recencyDays * DAY), 0, 1);
  const heat = (BACKFILL.heatFloor + (1 - BACKFILL.heatFloor) * recency) * between(rand, 0.55, 1);
  const share = Math.min(1, span / DAY) ** 0.7;
  plan.heat = Math.round(heat * 1000) / 1000;

  const iso = (t: number) => new Date(t).toISOString();
  // 열린 때와 닫힌 때 사이로(양 끝에서 1초 안쪽)
  const inside = (t: number) => Math.round(clamp(t, start + 1000, end - 1000));
  // 들른 때: 열리고 얼마 안 돼 많이 오고 갈수록 줄어요
  const pad = Math.min(20_000, span / 4);
  const early = () => start + pad + (span - 2 * pad) * rand() ** 1.8;

  const [audLo, audHi] = BACKFILL.audience;
  const audienceSize = Math.min(users.length, Math.round((audLo + (audHi - audLo) * heat) * share));
  if (audienceSize < 2) return plan;
  const audience = shuffled(users, rand).slice(0, audienceSize);
  const others = users.filter((u) => !audience.includes(u));
  const visit = new Map(audience.map((u) => [u, early()] as const));
  plan.audience = audienceSize;

  // 투표: 시가총액 위쪽 종목일수록 많이. 종목마다 다른 사람들이 한 사람 1표.
  byMarketCap(nest.stocks).forEach((stock, k) => {
    const decay = BACKFILL.voteDecay / (BACKFILL.voteDecay + k);
    const n = Math.min(audienceSize, Math.round(BACKFILL.voteMax * heat * share * decay * between(rand, 0.6, 1)));
    const upShare = between(rand, 0.25, 0.75);
    for (const user of shuffled(audience, rand).slice(0, n)) {
      plan.votes.push({
        nest_id: nest.id,
        stock_id: stock.id,
        user_id: user,
        direction: rand() < upShare ? "up" : "down",
        at: iso(inside((visit.get(user) ?? start) + between(rand, 5_000, 8 * 60_000))),
      });
    }
  });

  // 채팅: 들른 사람 가운데 일부가 한두 줄씩. 글은 섞어 둔 묶음에서 되풀이 없이 꺼내요.
  const talk = byMarketCap(nest.stocks).slice(0, BACKFILL.talkStocks);
  const plainLine = drawer(unique(book.plain.map((t) => book.fill(t, {})), book.isShown), rand);
  const sectorLine = drawer(
    unique(nest.sectors.flatMap((s) => book.sector.map((t) => book.fill(t, { sector: s }))), book.isShown),
    rand,
  );
  const stockLine = drawer(
    unique(talk.flatMap((s) => book.stock.map((t) => book.fill(t, { stock: s.name }))), book.isShown),
    rand,
  );
  const nextBody = (): string | null => {
    const r = rand();
    if (r < BACKFILL.stockShare && stockLine) return stockLine();
    if (r < BACKFILL.stockShare + BACKFILL.sectorShare && sectorLine) return sectorLine();
    return plainLine ? plainLine() : null;
  };

  const [chatLo, chatHi] = BACKFILL.chatterShare;
  const chatters = shuffled(audience, rand).slice(0, Math.round(audienceSize * between(rand, chatLo, chatHi)));
  const chats: PastChatRow[] = [];
  for (const user of chatters) {
    let t = (visit.get(user) ?? start) + between(rand, 10_000, 5 * 60_000);
    const lines = geometric(rand, 0.45, BACKFILL.chatLinesMax);
    for (let i = 0; i < lines && t < end - 1000; i++) {
      const body = nextBody();
      if (body) chats.push({ nest_id: nest.id, user_id: user, body, at: iso(inside(t)) });
      t += between(rand, 30_000, 40 * 60_000);
    }
  }
  // 시각 순서로 넣어요(채팅 번호가 시각을 따라가게). 한 번에 넣을 수 있는 만큼만.
  chats.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  plan.chats = chats.slice(0, BACKFILL.batch);

  // 모이: 채팅 일부가 1~5개. 글쓴이 말고 들른 사람이, 글이 올라온 뒤 닫히기 전에.
  const [feedLo, feedHi] = BACKFILL.feedShare;
  const feedShare = feedLo + (feedHi - feedLo) * Math.min(1, heat);
  plan.chats.forEach((chat, i) => {
    if (rand() >= feedShare) return;
    const want = geometric(rand, 0.45, BACKFILL.feedMax);
    const givers = shuffled(audience, rand)
      .filter((u) => u !== chat.user_id)
      .slice(0, want);
    for (const user of givers) {
      const t = Date.parse(chat.at) + 3_000 - Math.log(1 - rand()) * 4 * 60_000;
      if (t >= end - 1000) continue;
      plan.feeds.push({ chat: i, user_id: user, at: iso(Math.round(t)) });
    }
  });
  plan.feeds.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  // 하트 · 스크랩: 들른 사람이 많이, 그 밖의 사람도 조금. 둥지마다 한 사람 1번.
  const marks = (count: number): MarkRow[] => {
    const fromAudience = Math.min(audience.length, Math.round(count * 0.75));
    const picked = [
      ...shuffled(audience, rand).slice(0, fromAudience),
      ...shuffled(others, rand).slice(0, count - fromAudience),
    ];
    return picked
      .map((user) => ({
        nest_id: nest.id,
        user_id: user,
        at: iso(inside(visit.has(user) ? (visit.get(user) ?? start) + between(rand, 0, 10 * 60_000) : early())),
      }))
      .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  };
  plan.likes = marks(Math.round(BACKFILL.heartMax * heat * share * between(rand, 0.6, 1)));
  plan.scraps = marks(Math.round(BACKFILL.scrapMax * heat * share * between(rand, 0.3, 1)));

  return plan;
}

// ── 표 채우기(12/10) ─────────────────────────────────────────
// 처음 계획은 종목마다 0~60표라 시가총액 아래쪽 종목은 0표가 되어 닫힌 둥지에 '표 없음'이 남았어요(12/10 석이).
// 닫힌 둥지의 모든 종목에 가상 이용자가 만든 투표 결과가 있게, 보이는 표가 topUpBelow보다 적은 종목에만 표를 더해요.
// - 처음 계획(planNest)과 다른 씨앗(둥지 번호 + 종목 id + 'topup')이라 늘 같지만 처음 계획과 겹치지 않아요.
// - 신호 건수를 읽지 않아요(위 '지키는 것'). 오른다 비율은 종목마다 무작위예요.
// - 시각은 둥지가 열려 있던 동안 고르게. 1분도 안 열린 둥지(8 · 9 · 10번)도 종목이 있으면 채워요(처음 계획은 비워 뒀어요).
// - 한 사람이 종목마다 1표. 이미 표를 낸 가상 이용자와 겹치면 DB crowd_vote가 'already'로 건너뛰어요(그만큼 조금 덜 들어가요).

/** 표 채우기 계획. existing은 종목 id → 지금 보이는 표 수(오른다 + 내린다, 없으면 0). users는 가상 이용자 id */
export function planVoteTopUp(
  nest: BackfillNest,
  users: readonly string[],
  existing: ReadonlyMap<string, number>,
): VoteRow[] {
  const start = Date.parse(nest.openedAt);
  const end = Date.parse(nest.endsAt);
  const span = end - start;
  if (!(span > 2) || users.length === 0) return [];
  // DB 시각은 마이크로초까지라 양 끝에서 조금 안쪽으로(1초, 아주 짧게 열린 둥지는 열린 시간의 1/10)
  const pad = Math.min(1000, span / 10);
  const [lo, hi] = BACKFILL.topUpVotes;
  const rows: VoteRow[] = [];
  byMarketCap(nest.stocks).forEach((stock, k) => {
    const have = existing.get(stock.id) ?? 0;
    if (have >= BACKFILL.topUpBelow) return;
    const rand = seeded(seedOf(`topup:${nest.id}:${stock.id}`));
    const top = lo + (hi - lo) * (BACKFILL.topUpDecay / (BACKFILL.topUpDecay + k));
    const target = Math.min(BACKFILL.voteMax, users.length, Math.round(between(rand, lo, top)));
    const n = Math.max(0, target - have);
    const upShare = between(rand, 0.25, 0.75);
    for (const user of shuffled(users, rand).slice(0, n)) {
      rows.push({
        nest_id: nest.id,
        stock_id: stock.id,
        user_id: user,
        direction: rand() < upShare ? "up" : "down",
        at: new Date(Math.floor(start + pad + (span - 2 * pad) * rand())).toISOString(),
      });
    }
  });
  return rows;
}

/** 참여자: 투표 · 채팅 · 모이를 남긴 가상 이용자 수(DB nest_people()과 같은 뜻) */
export function planPeople(plan: NestPlan): number {
  return new Set([
    ...plan.votes.map((v) => v.user_id),
    ...plan.chats.map((c) => c.user_id),
    ...plan.feeds.map((f) => f.user_id),
  ]).size;
}

// ── 종목방 ───────────────────────────────────────────────────

export type BackfillRoom = { id: string; name: string; sector: string | null };
export type RoomLineRow = { stock_id: string; user_id: string; body: string; at: string };

/** 종목방 하나의 계획(기획서 7절). now(돌리는 때)로부터 roomHours 안, 최근일수록 많이, 새벽은 드물게 */
export function planRoom(
  room: BackfillRoom,
  users: readonly string[],
  book: RoomLineBook,
  now: number,
  /** 줄 수의 아래 · 위 끝(비우면 BACKFILL.roomLines). 04 '실시간 인기 채팅방'의 방은 더 많이(12/10) */
  lines: readonly [number, number] = BACKFILL.roomLines,
): RoomLineRow[] {
  const rand = seeded(seedOf(`room:${room.id}`));
  const slots = { stock: room.name, sector: room.sector };
  const bodies = shuffled(
    unique([...book.plain, ...book.stock].map((t) => book.fill(t, slots)), book.isShown),
    rand,
  );
  const [lo, hi] = lines;
  const count = Math.min(bodies.length, lo + Math.floor(rand() * (hi - lo + 1)));
  if (count === 0 || users.length === 0) return [];

  const talkers = shuffled(users, rand).slice(
    0,
    clamp(Math.round(count * between(rand, 0.55, 0.85)), 1, users.length),
  );
  const when = () => {
    let t = now;
    for (let i = 0; i < 8; i++) {
      t = now - BACKFILL.roomHours * HOUR * rand() ** 1.6;
      const hour = new Date(t + 9 * HOUR).getUTCHours(); // 서울 시각
      if (hour >= 7 || hour < 1 || rand() < 0.25) break;
    }
    return Math.round(Math.min(t, now - 5_000));
  };

  return bodies
    .slice(0, count)
    .map((body, i) => ({
      stock_id: room.id,
      user_id: i < talkers.length ? talkers[i] : talkers[Math.floor(rand() * talkers.length)],
      body,
      at: new Date(when()).toISOString(),
    }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

// 가상 이용자 활동 엔진의 계획(시연 커뮤니티 채우기 기획서 3 · 4절, 12/9 석이가 정함).
//
// 순수 함수만 둬요. DB를 읽고 쓰는 일은 lib/crowd/run.ts가 해요.
// 이 파일에는 런타임 import가 없어요(node 시험과 Next가 같이 읽게). 문장 묶음과 둥지 지킴이 규칙 판정은 부르는 쪽이 넘겨요.
//
// 지키는 것
// - 엔진은 열린 둥지만 건드려요. 모든 활동의 시각은 그 바퀴 안이고 둥지가 닫히기 전이에요.
// - 같은 둥지 · 같은 분(minute)은 늘 같은 계획이에요(둥지 번호 + 분이 씨앗). 예약 실행이 두 번 와도 run.ts가 한 번만 돌려요.
// - 가상 투표는 신호(상승 · 하락 건수)를 읽지 않아요. 종목은 id · 이름 · 시가총액만 받아요(루트 CLAUDE.md 4절).
// - 보통 채팅은 문장 묶음의 보통 글에 이름을 넣고 둥지 지킴이 규칙을 그대로 통과한(shown) 글만 써요.
//   걸리는 글은 운영자가 고른 폭주 장면(planBurst)에만 섞어요.
// - 모이는 엔진이 보낸 가상 이용자의 글에, 쓴 사람이 아닌 가상 이용자만 줘요(실제 이용자의 글에는 주지 않아요. DB crowd_feed()도 막아요).
// - 빈도는 모두 가안이에요(ENGINE). 리허설에서 보며 고쳐요.

const MINUTE = 60_000;

export const ENGINE = {
  /** 한 바퀴(예약 실행 1분)에 활동을 흩는 시간. 함수 한도(60초) 안에 끝나게 */
  windowMs: 50_000,
  /** 둥지마다 1분에 채팅 줄 수(기획서 4절 2~6) */
  chatPerMin: [2, 6] as const,
  /** 새 둥지는 처음 30분 동안 천천히 늘어요(이 몫에서 1까지) */
  rampMs: 30 * MINUTE,
  rampFloor: 0.25,
  /** 연 지 2시간 안에는 채팅 · 투표를 더 많이 */
  earlyMs: 120 * MINUTE,
  earlyBoost: 1.5,
  /** 둥지마다 1분에 투표 수(기획서 4절 1~4). 시가총액 k번째(0부터) 종목의 몫은 voteDecay / (voteDecay + k) */
  votePerMin: [1, 4] as const,
  voteDecay: 3,
  /** 둥지마다 1분에 하트 · 스크랩 평균(기획서 4절 10분에 1~5 · 0~3) */
  heartPerMin: 0.3,
  scrapPerMin: 0.15,
  /** 가상 채팅 가운데 모이를 받는 글의 몫 · 한 글의 모이 위 끝(기획서 4절 '약 20%가 1~5개') */
  feedShare: 0.2,
  feedMax: 5,
  /** 글이 올라온 뒤 모이가 오는 때(이 사이에 흩어요) · 기억하는 시간 */
  feedDelayMs: [10_000, 8 * MINUTE] as const,
  feedMemoryMs: 10 * MINUTE,
  /** 채팅 가운데 종목 이름 · 섹터 이름이 든 글의 몫(기획서 4절 '약 30%') */
  stockShare: 0.3,
  sectorShare: 0.2,
  /** 종목 이름 자리에 넣는 종목: 시가총액 위에서 몇 개 */
  talkStocks: 6,
  /** 둥지마다 1분에 가상 종목방 글 평균(종목 시트의 종목방 칸 '최근 채팅'이 바뀌게) */
  roomPerMin: 0.3,
  /** 운영자가 고르는 세기(곱하는 수)의 아래 · 위 끝 */
  scale: [0.25, 3] as const,
  /** 같은 가상 이용자의 채팅 사이(DB post_chat의 '1초에 1건'보다 넉넉히) */
  sameUserGapMs: 1_500,
} as const;

/** 폭주 장면(기획서 4절): 40초 동안 12~15명이 25~30줄, 같은 글 4~6줄과 걸리는 글 3~4줄 */
export const BURST = {
  ms: 40_000,
  users: [12, 15] as const,
  lines: [25, 30] as const,
  repeat: [4, 6] as const,
  flagged: [3, 4] as const,
  /** 폭주 장면에 섞는 걸리는 글의 구분(리딩 · 외부 유도 · 투자 권유 · 연락처) */
  flaggedKinds: ["leading", "outside", "advice", "contact"] as const,
} as const;

// ── 씨앗과 무작위(lib/crowd/backfill.ts와 같은 방식) ───────────────────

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
const intBetween = (rand: Rand, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

function shuffled<T>(list: readonly T[], rand: Rand): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 평균이 mean인 정수(소수 부분은 그만큼의 몫으로 하나 더).
function countOf(rand: Rand, mean: number): number {
  const whole = Math.floor(mean);
  return whole + (rand() < mean - whole ? 1 : 0);
}

// ── 넘겨받는 것 ──────────────────────────────────────────────

export type EngineFill = (
  template: string,
  slots: { sector?: string | null; stock?: string | null },
) => string | null;

/** 문장 묶음(lib/crowd/lines.ts)과 판정. isShown은 둥지 지킴이 규칙을 그대로 통과하면 true */
export type EngineBook = {
  plain: readonly string[];
  sector: readonly string[];
  stock: readonly string[];
  roomPlain: readonly string[];
  roomStock: readonly string[];
  fill: EngineFill;
  isShown: (text: string) => boolean;
};

/** 둥지의 종목 한 줄. 신호 건수는 받지 않아요(위 '지키는 것') */
export type EngineStock = { id: string; name: string; marketCap: number | null };

export type EngineNest = {
  id: number;
  openedAt: string;
  closesAt: string;
  stocks: readonly EngineStock[];
  sectors: readonly string[];
};

/** 엔진이 지난 바퀴에 보낸 가상 채팅(모이를 줄 곳). userId는 쓴 가상 이용자 */
export type RecentChat = { id: number; nestId: number; userId: string; at: string };

export type EngineAction =
  | { kind: "chat"; at: number; nestId: number; userId: string; body: string }
  | { kind: "vote"; at: number; nestId: number; stockId: string; userId: string; direction: "up" | "down" }
  | { kind: "like"; at: number; nestId: number; userId: string }
  | { kind: "scrap"; at: number; nestId: number; userId: string }
  | { kind: "feed"; at: number; nestId: number; messageId: number; userId: string }
  | { kind: "room"; at: number; nestId: number; stockId: string; userId: string; body: string };

export type TickInput = {
  /** 바퀴가 시작하는 때(ms). 분 씨앗은 이 값에서 나와요 */
  now: number;
  nests: readonly EngineNest[];
  /** 가상 이용자 id(늘 같은 순서로 넘겨요) */
  users: readonly string[];
  recent: readonly RecentChat[];
  /** 세기(1이 기본). ENGINE.scale 안으로 잘라요 */
  scale: number;
  book: EngineBook;
};

// ── 공통 ────────────────────────────────────────────────────

export function clampScale(scale: unknown): number {
  const n = typeof scale === "number" && Number.isFinite(scale) ? scale : 1;
  return Math.min(Math.max(n, ENGINE.scale[0]), ENGINE.scale[1]);
}

/** 시가총액이 큰 순서(없으면 뒤), 같으면 id 순서 */
function byMarketCap(stocks: readonly EngineStock[]): EngineStock[] {
  return stocks.slice().sort((a, b) => {
    const ca = a.marketCap ?? -1;
    const cb = b.marketCap ?? -1;
    if (ca !== cb) return cb - ca;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** 둥지의 지금 세기: 처음 30분은 천천히 늘고, 2시간 안에는 더 많이 */
export function nestPace(openedAt: number, now: number): number {
  const age = Math.max(0, now - openedAt);
  if (age < ENGINE.rampMs) return ENGINE.rampFloor + (1 - ENGINE.rampFloor) * (age / ENGINE.rampMs);
  if (age < ENGINE.earlyMs) return ENGINE.earlyBoost;
  return 1;
}

// 둥지 하나의 채팅 글 만들기(보통 글 · 섹터 이름 · 종목 이름). 규칙을 통과하지 못하면 다른 글을 골라요.
function chatWriter(nest: EngineNest, book: EngineBook, rand: Rand): () => string | null {
  const talk = byMarketCap(nest.stocks).slice(0, ENGINE.talkStocks);
  return () => {
    for (let tries = 0; tries < 8; tries++) {
      const r = rand();
      let text: string | null;
      if (r < ENGINE.stockShare && talk.length > 0 && book.stock.length > 0) {
        const s = talk[Math.floor(rand() * talk.length)];
        text = book.fill(book.stock[Math.floor(rand() * book.stock.length)], { stock: s.name });
      } else if (r < ENGINE.stockShare + ENGINE.sectorShare && nest.sectors.length > 0 && book.sector.length > 0) {
        const sector = nest.sectors[Math.floor(rand() * nest.sectors.length)];
        text = book.fill(book.sector[Math.floor(rand() * book.sector.length)], { sector });
      } else {
        text = book.plain.length > 0 ? book.plain[Math.floor(rand() * book.plain.length)] : null;
      }
      if (text && book.isShown(text)) return text;
    }
    return null;
  };
}

// 같은 이용자의 채팅이 너무 붙지 않게 뒤로 밀어요(밀린 것이 끝을 넘으면 뺌).
function spaceChats(actions: EngineAction[], end: number): EngineAction[] {
  const last = new Map<string, number>();
  const out: EngineAction[] = [];
  for (const a of actions.slice().sort((x, y) => x.at - y.at)) {
    if (a.kind !== "chat") {
      out.push(a);
      continue;
    }
    const prev = last.get(a.userId);
    const at = prev !== undefined && a.at < prev + ENGINE.sameUserGapMs ? prev + ENGINE.sameUserGapMs : a.at;
    if (at >= end) continue;
    last.set(a.userId, at);
    out.push({ ...a, at });
  }
  return out.sort((x, y) => x.at - y.at);
}

// ── 한 바퀴(1분) ─────────────────────────────────────────────

/** 한 바퀴의 활동. 시각순이에요 */
export function planTick(input: TickInput): EngineAction[] {
  const { now, users, book } = input;
  if (users.length < 2) return [];
  const scale = clampScale(input.scale);
  const minute = Math.floor(now / MINUTE);
  const start = now;
  const windowEnd = now + ENGINE.windowMs;
  const actions: EngineAction[] = [];

  for (const nest of input.nests) {
    const openedAt = Date.parse(nest.openedAt);
    const closesAt = Date.parse(nest.closesAt);
    // 닫히기 1초 전까지만, 열리기 전 시각은 쓰지 않아요.
    const lo = Math.max(start, openedAt + 1_000);
    const hi = Math.min(windowEnd, closesAt - 1_000);
    if (!(hi > lo)) continue;
    const rand = seeded(seedOf(`tick:${nest.id}:${minute}`));
    const span = (hi - lo) / ENGINE.windowMs;
    const pace = nestPace(openedAt, now) * scale * span;
    const at = () => Math.floor(between(rand, lo, hi));
    const who = shuffled(users, rand);
    let w = 0;
    const nextUser = () => who[w++ % who.length];

    // 채팅
    const write = chatWriter(nest, book, rand);
    const chats = countOf(rand, between(rand, ENGINE.chatPerMin[0], ENGINE.chatPerMin[1]) * pace);
    for (let i = 0; i < chats; i++) {
      const body = write();
      if (body) actions.push({ kind: "chat", at: at(), nestId: nest.id, userId: nextUser(), body });
    }

    // 투표: 시가총액 위쪽 종목일수록 많이. 오른다 비율은 둥지 · 종목마다 무작위(신호를 읽지 않음)
    const ranked = byMarketCap(nest.stocks);
    if (ranked.length > 0) {
      const weights = ranked.map((_, k) => ENGINE.voteDecay / (ENGINE.voteDecay + k));
      const total = weights.reduce((a, b) => a + b, 0);
      const votes = countOf(rand, between(rand, ENGINE.votePerMin[0], ENGINE.votePerMin[1]) * pace);
      for (let i = 0; i < votes; i++) {
        let pick = rand() * total;
        let k = 0;
        while (k < ranked.length - 1 && pick >= weights[k]) pick -= weights[k++];
        const stock = ranked[k];
        const upShare = between(seeded(seedOf(`lean:${nest.id}:${stock.id}`)), 0.25, 0.75);
        actions.push({
          kind: "vote",
          at: at(),
          nestId: nest.id,
          stockId: stock.id,
          userId: nextUser(),
          direction: rand() < upShare ? "up" : "down",
        });
      }

      // 가상 종목방 글(시가총액 위쪽 종목)
      const rooms = countOf(rand, ENGINE.roomPerMin * pace);
      const roomStocks = ranked.slice(0, ENGINE.talkStocks);
      for (let i = 0; i < rooms; i++) {
        const stock = roomStocks[Math.floor(rand() * roomStocks.length)];
        const useName = rand() < 0.5 && book.roomStock.length > 0;
        const body = useName
          ? book.fill(book.roomStock[Math.floor(rand() * book.roomStock.length)], { stock: stock.name })
          : book.roomPlain.length > 0
            ? book.roomPlain[Math.floor(rand() * book.roomPlain.length)]
            : null;
        if (body && book.isShown(body))
          actions.push({ kind: "room", at: at(), nestId: nest.id, stockId: stock.id, userId: nextUser(), body });
      }
    }

    // 하트 · 스크랩(DB가 한 사람 1번을 지켜요. 이미 누른 사람이면 건너뛰어요)
    const hearts = countOf(rand, ENGINE.heartPerMin * pace);
    for (let i = 0; i < hearts; i++) actions.push({ kind: "like", at: at(), nestId: nest.id, userId: nextUser() });
    const scraps = countOf(rand, ENGINE.scrapPerMin * pace);
    for (let i = 0; i < scraps; i++) actions.push({ kind: "scrap", at: at(), nestId: nest.id, userId: nextUser() });
  }

  // 모이: 지난 바퀴들에 보낸 가상 채팅마다 받을지 · 몇 개 · 언제를 글 번호로 정해 두고, 이 바퀴 안에 오는 것만 줘요.
  const open = new Map(input.nests.map((n) => [n.id, Date.parse(n.closesAt)]));
  for (const c of input.recent) {
    const closesAt = open.get(c.nestId);
    if (closesAt === undefined) continue;
    for (const f of feedsFor(c, users)) {
      if (f.at >= start && f.at < windowEnd && f.at < closesAt - 1_000)
        actions.push({ kind: "feed", at: f.at, nestId: c.nestId, messageId: c.id, userId: f.userId });
    }
  }

  return spaceChats(actions, windowEnd);
}

/** 가상 채팅 하나가 받을 모이(언제 · 누구). 글 번호가 씨앗이라 늘 같아요. 쓴 사람은 빼요 */
export function feedsFor(chat: RecentChat, users: readonly string[]): { at: number; userId: string }[] {
  const rand = seeded(seedOf(`feed:${chat.id}`));
  if (rand() >= ENGINE.feedShare) return [];
  const n = intBetween(rand, 1, ENGINE.feedMax);
  const givers = shuffled(
    users.filter((u) => u !== chat.userId),
    rand,
  ).slice(0, n);
  const posted = Date.parse(chat.at);
  return givers
    .map((userId) => ({ userId, at: Math.floor(posted + between(rand, ENGINE.feedDelayMs[0], ENGINE.feedDelayMs[1])) }))
    .sort((a, b) => a.at - b.at);
}

// ── 폭주 장면 ────────────────────────────────────────────────

export type BurstInput = {
  now: number;
  nest: EngineNest;
  users: readonly string[];
  book: EngineBook;
  /** 똑같이 보내는 보통 글(lib/crowd/lines.ts BURST_REPEAT_LINES) */
  repeatLines: readonly string[];
  /** 걸리는 글(BURST.flaggedKinds 구분만 넘겨요) */
  flaggedLines: readonly string[];
};

/** 폭주 장면의 채팅(시각순). 앞쪽에 몰리게 흩어요 */
export function planBurst(input: BurstInput): Extract<EngineAction, { kind: "chat" }>[] {
  const { now, nest, book } = input;
  if (input.users.length < 2) return [];
  const rand = seeded(seedOf(`burst:${nest.id}:${now}`));
  const closesAt = Date.parse(nest.closesAt);
  const end = Math.min(now + BURST.ms, closesAt - 1_000);
  if (!(end > now)) return [];

  const people = shuffled(input.users, rand).slice(0, intBetween(rand, BURST.users[0], BURST.users[1]));
  const total = intBetween(rand, BURST.lines[0], BURST.lines[1]);
  const bodies: string[] = [];
  if (input.repeatLines.length > 0) {
    const same = input.repeatLines[Math.floor(rand() * input.repeatLines.length)];
    const n = intBetween(rand, BURST.repeat[0], BURST.repeat[1]);
    for (let i = 0; i < n; i++) bodies.push(same);
  }
  const flagged = shuffled(input.flaggedLines, rand).slice(0, intBetween(rand, BURST.flagged[0], BURST.flagged[1]));
  bodies.push(...flagged);
  const write = chatWriter(nest, book, rand);
  for (let tries = 0; bodies.length < total && tries < total * 4; tries++) {
    const body = write();
    if (body) bodies.push(body);
  }

  const chats = shuffled(bodies, rand).map((body, i) => ({
    kind: "chat" as const,
    // 앞쪽에 몰리게(글 속도 조건): u^1.3
    at: Math.floor(now + (end - now) * Math.pow(rand(), 1.3)),
    nestId: nest.id,
    userId: people[i % people.length],
    body,
  }));
  return spaceChats(chats, end) as Extract<EngineAction, { kind: "chat" }>[];
}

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
//
// 12/10 석이 요청으로 더한 것(가안)
// - 둥지마다 가상 참여자 무리 50~200명(rosterOf). 그 둥지의 채팅 · 투표 · 모이 · 하트 · 스크랩은 이 무리만 해요.
//   무리 가운데 그 분에 채팅방에 '들어와 있는' 사람은 DB crowd_presence에 남겨 SQL이 세요(presenceOf, 화면의 사람 수).
// - 채팅은 둥지마다 다르게: '언제 + 해 본 것 + 느낌' 조각과 보통 글 · 이름 든 글을 모아 둥지마다 순서를 섞고,
//   앞말 · 끝말을 붙여요. 둥지가 열린 뒤 몇 번째 글인지로 고르므로 한 둥지 안에서 같은 글이 다시 나오지 않아요(chatPoolOf).
// - 엔진이 보낸 가상 채팅 일부는 몇 분 뒤 쓴 사람이 고치거나 지워요(changeFor). 지울 글에는 모이를 주지 않아요.
// - 하트는 늘었다 줄었다 해요. 열린 둥지는 하트 거두기를 섞고, 닫힌 둥지도 바퀴마다 몇 개를 골라 하트를 더하거나 거둬요.
//
// 12/10 오후 석이 요청으로 더한 것(가안): 실제 커뮤니티처럼
// - 사람마다 말투(personaOf): 끝말 버릇(lines.ts CROWD_FLAIRS) · 관심 종목. 관심 종목 이름이 든 글은 그 종목에 관심 있는 사람이 먼저 써요.
// - 일상 숫자 · 영어 · 기호 · 이모지가 든 글(NEST_CASUAL_LINES)도 글감에 넣어요.
// - 채팅 시각은 고르게 흩지 않고 몇 군데에 몰려요(대화가 붙었다 끊겼다).
// - 오타: 글 끝에 자판 글자 하나를 잘못 붙여 보냈다가 몇 초 뒤 고쳐요. 지운 글 일부는 몇 초 뒤 같은 글로 다시 올려요.
// - 말썽 계정: 서울 날짜마다 무리에서 8명을 골라, 가끔 보통 바퀴에 걸리는 글(FLAGGED_LINES)을 보내요.
//   둥지 지킴이가 실제 규칙대로 가리고 벌점 · 조치 단계(경고 → 채팅 금지 → 채팅 정지 → 7일 → 임시 이용 정지)를 밟아요.
//   영구 이용 정지는 운영자가 '임시 이용 정지 검토'에서 정해요.
// - 말하는 방식(personaOf의 register): 존댓말 · 반말 · 혼잣말. 반말 · 혼잣말인 사람은 그 묶음(NEST_BANMAL_LINES · NEST_SELF_LINES)에서 골라요.
// - 몇 명이 함께 나누는 대화(NEST_THREADS 대본): 둥지마다 가끔, 서로 다른 2~3명이 몇 초 간격으로 차례로 말해요.

const MINUTE = 60_000;

export const ENGINE = {
  /** 한 바퀴(예약 실행 1분)에 활동을 흩는 시간. 함수 한도(60초) 안에 끝나게 */
  windowMs: 50_000,
  /** 둥지마다 1분에 채팅 줄 수. 12/12 석이 요청(가안): 숫자가 자연스럽게, 채팅 · 모이 수가 조회수보다 과하게 많지 않게.
   *  예전 2~6줄이면 둥지 하나에 하루 3,000줄이 넘어 조회수(150쯤)의 20배였어요. 지금 어림은 하루 150~250줄로 조회수와 비슷해요
   *  (처음 10분 openBoost배, 2시간 earlyBoost배, 서울 새벽은 들어와 있는 사람이 적어요). */
  chatPerMin: [0.06, 0.16] as const,
  /** 발언 직후(12/11 석이 요청, 가안): 새 둥지는 처음 10분이 가장 붐벼요(채팅 · 투표 openBoost배).
   *  사람은 무리의 arriveFloor 몫에서 시작해 10분 동안 다 들어와요. 이 10분의 글은 '발언 직후 글'(book.opening)에서 먼저 골라요.
   *  전에는 처음 30분을 0.25배에서 천천히 늘려, 사람 수는 많은데 채팅이 거의 없어 보였어요. */
  openMs: 10 * MINUTE,
  openBoost: 15,
  arriveFloor: 0.15,
  /** 처음 몇 분은 '발언 직후 글'만, 그 뒤 openMs까지는 이 몫만큼 섞어요 */
  openOnlyMin: 3,
  openShare: 0.5,
  /** 발언 직후 글감을 분마다 몇 개씩 넘기는지(planTick openCore) */
  openStride: 5,
  /** 연 지 2시간 안에는 채팅 · 투표를 더 많이 */
  earlyMs: 120 * MINUTE,
  earlyBoost: 2.5,
  /** 둥지마다 1분에 투표 수(기획서 4절 1~4). 시가총액 k번째(0부터) 종목의 몫은 voteDecay / (voteDecay + k) */
  votePerMin: [0.3, 1] as const,
  voteDecay: 3,
  /** 둥지마다 1분에 하트 · 스크랩 평균(기획서 4절 10분에 1~5 · 0~3) */
  heartPerMin: 0.3,
  scrapPerMin: 0.15,
  /** 가상 채팅 가운데 모이를 받는 글의 몫 · 한 글의 모이 위 끝(기획서 4절 '약 20%가 1~5개') */
  feedShare: 0.1,
  feedMax: 3,
  /** 글이 올라온 뒤 모이가 오는 때(이 사이에 흩어요) · 기억하는 시간 */
  feedDelayMs: [10_000, 8 * MINUTE] as const,
  feedMemoryMs: 10 * MINUTE,
  /** 채팅 가운데 종목 이름 · 섹터 이름이 든 글의 몫(기획서 4절 '약 30%') */
  stockShare: 0.3,
  sectorShare: 0.2,
  /** 종목 이름 자리에 넣는 종목: 시가총액 위에서 몇 개 */
  talkStocks: 6,
  /** 열린 둥지의 종목방마다 1분에 가상 글 평균(12/10 동동 요청, 가안). 둥지에 나온 모든 종목방에 넣어요.
   *  시가총액 위 talkStocks개는 roomPerMin, 나머지는 roomRestPerMin. 전에는 둥지마다 0.3줄을 위 6종목에만 넣어
   *  방 하나에 20분에 한 줄꼴이었고 나머지 종목방은 글이 없었어요. */
  roomPerMin: 1.2,
  roomRestPerMin: 0.5,
  /** 04 '실시간 인기 채팅방'의 종목방(hotRooms)마다 1분에 글 평균. 목록 앞 방일수록 이 위 끝에 가까워요(12/10) */
  hotRoomPerMin: [0.3, 1.2] as const,
  /** 04 종목방마다 글을 쓰는 가상 이용자 무리(이 사이, 방마다 늘 같음) */
  hotRoomRoster: [80, 220] as const,
  /** 운영자가 고르는 세기(곱하는 수)의 아래 · 위 끝 */
  scale: [0.25, 3] as const,
  /** 같은 가상 이용자의 채팅 사이(DB post_chat의 '1초에 1건'보다 넉넉히) */
  sameUserGapMs: 1_500,
  /** 둥지마다 가상 참여자 무리(12/10 석이 요청 50~200명) */
  roster: [120, 260] as const,
  /** 무리 가운데 채팅방에 들어와 있는 몫(둥지마다 이 사이) · 한 사람이 들어왔다 나가는 단위(분).
   *  12/12(가안): 지금 보는 사람은 조회수보다 훨씬 적어요. 예전 0.45~0.8이면 들어와 있는 사람이 조회수와 거의 같았어요 */
  presentShare: [0.05, 0.12] as const,
  sessionMin: [6, 20] as const,
  /** 들렀다 간 사람(12/12 석이 요청, 가안): 무리는 24시간 동안 모두 한 번씩 둥지를 봐요(조회수). 들르는 때는 사람마다 늘 같고,
   *  visitBurst 몫은 열린 뒤 visitBurstMin분 안에(발언 직후 몰림), 나머지는 평균 visitTauMin분의 지수 분포로 흩어요.
   *  들렀다 간 사람은 조회수에만 들어가고, 지금 보는 사람 수에는 들어가지 않아요(DB crowd_viewed, DB 변경 52번). */
  visitBurst: 0.35,
  visitBurstMin: 10,
  visitTauMin: 480,
  /** 서울 새벽(0~7시)에는 들어와 있는 몫을 이만큼 줄여요 */
  nightFactor: 0.6,
  /** 한 바퀴에 둥지마다 채팅 위 끝(글 순번 칸). 둥지 하나의 24시간 글 수 = 1440 × 이 값 이하 */
  chatSlots: 10,
  /** '언제 + 해 본 것 + 느낌' 세 마디 글은 이 가운데 하나만 써요(긴 글만 이어지지 않게) */
  threePartEvery: 12,
  /** 가상 채팅을 쓴 사람이 고치는 몫 · 지우는 몫과 그때(글이 올라온 뒤) */
  editShare: 0.05,
  editDelayMs: [20_000, 4 * MINUTE] as const,
  deleteShare: 0.025,
  deleteDelayMs: [15_000, 3 * MINUTE] as const,
  /** 열린 둥지 하트 거두기(1분 평균) */
  unheartPerMin: 0.12,
  /** 끝말이 없는 글에 그 사람의 버릇을 붙이는 몫 */
  flairShare: 0.45,
  /** 채팅이 몰리는 곳(한 바퀴에 둥지마다 이 사이 개수) · 몰리는 몫 · 퍼짐 */
  clusters: [1, 3] as const,
  clusterShare: 0.65,
  clusterSpreadMs: 7_000,
  /** 오타를 내고 고치는 몫 · 고치는 때(보낸 뒤) */
  typoShare: 0.04,
  typoFixMs: [4_000, 25_000] as const,
  /** 지운 글을 같은 글로 다시 올리는 몫 · 때(지운 뒤) */
  repostShare: 0.4,
  repostDelayMs: [3_000, 15_000] as const,
  /** 말썽 계정 수(서울 날짜마다 바뀜) · 둥지마다 1분에 걸리는 글을 보낼 몫 */
  troublemakers: 8,
  troublePerMin: 0.012,
  /** 말하는 방식의 몫(존댓말 · 반말 · 혼잣말, 사람마다 하나) */
  registerShare: { polite: 0.55, banmal: 0.25, self: 0.2 },
  /** 대본 대화: 둥지마다 1분에 시작할 몫 · 마디 사이 */
  threadPerMin: 0.08,
  threadGapMs: [4_000, 14_000] as const,
  /** 말썽 장면(도배 · 어그로 · 시비): 둥지마다 1분에 시작할 몫 */
  spamPerMin: 0.006,
  trollPerMin: 0.012,
  fightPerMin: 0.006,
  /** 도배: 같은 글을 보내는 수 · 사이(1초에 1건 문 앞 확인보다 길게) · 한 글 안 반복 도배의 몫 */
  spamCount: [4, 6] as const,
  spamGapMs: [1_300, 3_000] as const,
  spamOneShare: 0.35,
  /** 어그로 글 가운데 다른 사람 셋이 신고하는 몫(3명이면 5분 채팅 금지, DB 변경 29번) · 답하는 사람 수 */
  trollReportShare: 0.5,
  trollReplies: [0, 2] as const,
  /** 말썽 장면의 마디 사이 · 신고하는 사람 수 */
  sceneGapMs: [2_500, 6_000] as const,
  reporters: 3,
  /** 페르소나의 관심 섹터가 그 둥지 섹터와 겹치는 사람이 무리에 뽑힐 무게(12/10 오후, 가안) */
  affinity: 3,
} as const;

export type Register = "polite" | "banmal" | "self";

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
  /** 엮는 조각(lines.ts NEST_CHAT_*). 없으면 위 글에서만 골라요 */
  when?: readonly string[];
  did?: readonly string[];
  felt?: readonly string[];
  openers?: readonly string[];
  tails?: readonly string[];
  /** 고칠 때 덧붙이는 말(lines.ts EDIT_ADDONS). 없으면 고치지 않아요 */
  editAddons?: readonly string[];
  /** 12/10 오후: 일상 숫자 · 영어 · 기호 · 이모지 글(NEST_CASUAL_LINES), 사람마다 끝말 버릇(CROWD_FLAIRS),
   *  오타 자판 글자(CROWD_TYPO_KEYS), 말썽 계정이 보내는 걸리는 글(FLAGGED_LINES의 글). 없으면 그 일을 하지 않아요 */
  casual?: readonly string[];
  flairs?: readonly (readonly string[])[];
  typoKeys?: readonly string[];
  flagged?: readonly string[];
  /** 반말 · 혼잣말 글(이름 자리 있음)과 대본 대화(lines.ts NEST_BANMAL_LINES · NEST_SELF_LINES · NEST_THREADS). 없으면 모두 존댓말 */
  banmal?: readonly string[];
  self?: readonly string[];
  threads?: readonly (readonly { who: number; text: string }[])[];
  /** 12/11(가안): 발언 직후 글(lines.ts NEST_OPENING_LINES, 이름 자리 있음) · 발언 직후 대화 대본(NEST_OPENING_THREADS) ·
   *  발언 직후에 쓰지 않을 말(NEST_NOT_EARLY). 없으면 예전처럼 모든 때에 같은 글감이에요 */
  opening?: readonly string[];
  openingThreads?: readonly (readonly { who: number; text: string }[])[];
  notEarly?: readonly string[];
  /** 12/10 오후: 말썽 장면(lines.ts CROWD_SPAM_* · CROWD_TROLL_* · CROWD_FIGHTS). 없으면 하지 않아요 */
  spam?: readonly string[];
  spamOne?: readonly string[];
  spamReplies?: readonly string[];
  troll?: readonly { text: string; flag?: string }[];
  trollReplies?: readonly string[];
  fights?: readonly (readonly { who: number; text: string; flag?: string; reported?: true }[])[];
  /** 12/10 오후(가안): 가상 이용자의 페르소나(lib/crowd/personas.ts의 engineProfileOf). 관심 섹터 · 자주 들어오는 시각 ·
   *  말하는 방식의 몫만 와요. 없으면(또는 null이면) 예전처럼 무작위예요 */
  profileOf?: (userId: string) => {
    sectors: readonly string[];
    weightAt: (seoulHour: number) => number;
    register: { polite: number; banmal: number; self: number };
  } | null;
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

/** 엔진이 지난 바퀴에 보낸 가상 채팅(모이 · 고치기 · 지우기를 할 곳). userId는 쓴 가상 이용자, body는 보낸 글 */
export type RecentChat = { id: number; nestId: number; userId: string; at: string; body?: string };

export type EngineAction =
  | {
      kind: "chat";
      at: number;
      nestId: number;
      userId: string;
      body: string;
      /** 보낸 글이 보이면 이 사람들이 신고해요(말썽 장면) */
      reportBy?: string[];
      /** 말썽 글: 모이 · 고치기 · 지우기 대상으로 기억하지 않아요 */
      quiet?: true;
    }
  | { kind: "vote"; at: number; nestId: number; stockId: string; userId: string; direction: "up" | "down" }
  | { kind: "like"; at: number; nestId: number; userId: string }
  | { kind: "scrap"; at: number; nestId: number; userId: string }
  | { kind: "feed"; at: number; nestId: number; messageId: number; userId: string }
  | { kind: "room"; at: number; nestId: number; stockId: string; userId: string; body: string }
  | { kind: "seen"; at: number; nestId: number; userIds: string[] }
  | { kind: "view"; at: number; nestId: number; userIds: string[] }
  | { kind: "unlike"; at: number; nestId: number; count: number }
  | { kind: "edit"; at: number; nestId: number; messageId: number; userId: string; body: string }
  | { kind: "delete"; at: number; nestId: number; messageId: number; userId: string };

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
  /** 04 '실시간 인기 채팅방'의 종목방(목록 순서). 둥지와 상관없이 바퀴마다 글을 넣어요(12/10 석이 요청) */
  hotRooms?: readonly HotRoom[];
};

/** 04 종목방. sector는 그 종목의 섹터 이름(DB stocks · sectors에서, 없으면 null) */
export type HotRoom = { id: string; name: string; sector: string | null };

/** 04 종목방에 글을 쓰는 사람들(방마다 늘 같은 무리) */
export function hotRoomRosterOf(stockId: string, users: readonly string[]): string[] {
  const rand = seeded(seedOf(`hotroom:${stockId}`));
  const size = Math.min(users.length, intBetween(rand, ENGINE.hotRoomRoster[0], ENGINE.hotRoomRoster[1]));
  return shuffled(users, rand).slice(0, size);
}

/**
 * 종목방에 그 분(minute)에 '들어와 있는' 사람(12/10 저녁 석이 요청: 종목방 참여자 수가 실시간으로 바뀌게).
 * 그 방의 무리(hotRoomRosterOf) 가운데, 둥지와 같은 규칙(presenceOf: 사람마다 6~20분 단위로 들어왔다 나감, 서울 새벽에는 덜)으로 골라요.
 * 씨앗은 종목 id라 늘 같고, 둥지 번호와 겹치지 않게 큰 수로 옮겨요. 웹 서버가 DB crowd_room_seen()에 남기고 SQL이 세요.
 */
export function roomPresenceOf(
  stockId: string,
  users: readonly string[],
  minute: number,
  profileOf?: EngineBook["profileOf"],
): string[] {
  const key = 2_000_000_000 + (seedOf(`room-present:${stockId}`) % 1_000_000_000);
  return presenceOf(key, hotRoomRosterOf(stockId, users), minute, profileOf);
}

/** 04 종목방의 글 묶음(방마다 순서를 섞어 늘 같음). 둥지 지킴이 규칙을 그대로 통과한 글만, 겹치지 않게 */
export function hotRoomPoolOf(room: HotRoom, book: EngineBook): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of [...book.roomPlain, ...book.roomStock]) {
    const body = book.fill(t, { stock: room.name, sector: room.sector });
    if (!body || seen.has(body) || !book.isShown(body)) continue;
    seen.add(body);
    out.push(body);
  }
  return shuffled(out, seeded(seedOf(`hotroom-pool:${room.id}`)));
}

/** 04 종목방 한 바퀴의 글. 분 번호로 묶음을 차례로 돌아서, 묶음을 다 쓰기 전에는 같은 글이 다시 나오지 않아요 */
export function planHotRooms(input: TickInput): EngineAction[] {
  const rooms = input.hotRooms ?? [];
  const { now, users, book } = input;
  if (rooms.length === 0 || users.length < 2) return [];
  const scale = clampScale(input.scale);
  const minute = Math.floor(now / MINUTE);
  const out: EngineAction[] = [];
  const [lo, hi] = ENGINE.hotRoomPerMin;
  rooms.forEach((room, k) => {
    const pool = hotRoomPoolOf(room, book);
    if (pool.length === 0) return;
    const rand = seeded(seedOf(`hotroom-tick:${room.id}:${minute}`));
    // 앞 방일수록 많이(첫 방 hi, 마지막 방 lo 쪽)
    const share = rooms.length > 1 ? 1 - k / (rooms.length - 1) : 1;
    const count = Math.min(3, countOf(rand, (lo + (hi - lo) * share) * scale * nightOf(now)));
    const roster = hotRoomRosterOf(room.id, users);
    for (let i = 0; i < count; i++) {
      out.push({
        kind: "room",
        at: Math.floor(now + ENGINE.windowMs * rand()),
        nestId: 0,
        stockId: room.id,
        userId: roster[Math.floor(rand() * roster.length)],
        body: pool[(minute * 3 + i) % pool.length],
      });
    }
  });
  return out;
}

/** 서울 새벽(0~7시)에는 덜 */
function nightOf(now: number): number {
  const hour = new Date(now + 9 * 60 * MINUTE).getUTCHours();
  return hour < 7 ? ENGINE.nightFactor : 1;
}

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

/** 둥지의 지금 세기: 발언 직후 10분이 가장 붐비고, 2시간 안에는 더 많이 */
export function nestPace(openedAt: number, now: number): number {
  const age = Math.max(0, now - openedAt);
  if (age < ENGINE.openMs) return ENGINE.openBoost;
  if (age < ENGINE.earlyMs) return ENGINE.earlyBoost;
  return 1;
}

/** 둥지의 가상 참여자 무리(50~200명). 둥지 번호가 씨앗이라 늘 같아요.
 *  페르소나가 있으면(12/10 오후, 가안) 그 둥지 섹터에 관심 있는 사람이 ENGINE.affinity배 더 잘 뽑혀요 */
export function rosterOf(
  nestId: number,
  users: readonly string[],
  sectors?: readonly string[],
  profileOf?: EngineBook["profileOf"],
): string[] {
  const rand = seeded(seedOf(`roster:${nestId}`));
  const size = Math.min(users.length, intBetween(rand, ENGINE.roster[0], ENGINE.roster[1]));
  if (!profileOf || !sectors || sectors.length === 0) return shuffled(users, rand).slice(0, size);
  const want = new Set(sectors);
  // 무게를 둔 뒤섞기: 열쇠 = u^(1/무게)가 큰 순서(무게가 클수록 앞에 오기 쉬워요)
  const keyed = users.map((u) => {
    const p = profileOf(u);
    const w = p && p.sectors.some((x) => want.has(x)) ? ENGINE.affinity : 1;
    return { u, k: Math.pow(rand(), 1 / w) };
  });
  return keyed.sort((a, b) => b.k - a.k || (a.u < b.u ? -1 : 1)).slice(0, size).map((x) => x.u);
}

/** 그 분(minute)에 채팅방에 들어와 있는 무리. 사람마다 들어왔다 나가는 단위(6~20분)가 달라요.
 *  openedAt(둥지가 열린 때, ms)을 주면 열린 뒤 openMs 동안 들어오는 몫이 arriveFloor에서 1까지 늘어요 */
export function presenceOf(
  nestId: number,
  roster: readonly string[],
  minute: number,
  profileOf?: EngineBook["profileOf"],
  openedAt?: number,
): string[] {
  const base = seeded(seedOf(`present:${nestId}`));
  let share = between(base, ENGINE.presentShare[0], ENGINE.presentShare[1]);
  const seoulHour = Math.floor(((minute + 9 * 60) % 1440) / 60);
  if (seoulHour < 7) share *= ENGINE.nightFactor;
  if (openedAt !== undefined) share *= arriveOf(openedAt, minute);
  return roster.filter((u) => {
    const r = seeded(seedOf(`session:${nestId}:${u}`));
    const len = intBetween(r, ENGINE.sessionMin[0], ENGINE.sessionMin[1]);
    const offset = Math.floor(r() * len);
    const block = Math.floor((minute + offset) / len);
    // 페르소나가 있으면 그 사람이 자주 들어오는 시각에 더, 아닐 때 덜(12/10 오후, 가안)
    const p = profileOf?.(u);
    const mine = p ? Math.min(0.95, share * p.weightAt(seoulHour)) : share;
    return seeded(seedOf(`in:${nestId}:${u}:${block}`))() < mine;
  });
}

/** 가상 이용자 한 사람의 말투(이용자 id가 씨앗이라 늘 같아요). flair는 book.flairs의 번호, interest는 시가총액 위 몇 번째 종목 */
export function personaOf(
  userId: string,
  book: EngineBook,
): { flair: number; interest: number; register: Register } {
  const r = seeded(seedOf(`persona:${userId}`));
  const n = book.flairs?.length ?? 0;
  const flair = n > 0 ? Math.floor(r() * n) : -1;
  const interest = Math.floor(r() * ENGINE.talkStocks);
  const x = seeded(seedOf(`register:${userId}`))();
  // 페르소나가 있으면 나이대마다 몫이 조금 달라요(12/10 오후, 가안). 지역 말투는 쓰지 않아요
  const share = book.profileOf?.(userId)?.register ?? ENGINE.registerShare;
  const register: Register = x < share.polite ? "polite" : x < share.polite + share.banmal ? "banmal" : "self";
  return { flair, interest, register };
}

/** 반말 · 혼잣말 글감: 이름 자리는 그 둥지의 종목 · 섹터를 돌아가며 채워요 */
export function talkPoolOf(nest: EngineNest, lines: readonly string[], book: EngineBook): string[] {
  const talk = byMarketCap(nest.stocks).slice(0, ENGINE.talkStocks).map((s) => s.name);
  const out: string[] = [];
  lines.forEach((t, k) => {
    const stock = talk.length > 0 ? talk[k % talk.length] : null;
    const sector = nest.sectors.length > 0 ? nest.sectors[k % nest.sectors.length] : null;
    const text = book.fill(t, { stock, sector });
    if (text && book.isShown(text)) out.push(text);
  });
  return [...new Set(out)];
}

/** 그 사람의 버릇을 붙인 글. 끝말이 이미 있거나 규칙에 걸리면 그대로예요 */
export function dressFor(body: string, userId: string, book: EngineBook, rand: Rand): string {
  const { flair } = personaOf(userId, book);
  const set = flair >= 0 ? book.flairs![flair] : [];
  if (set.length === 0 || !/[가-힣?]$/.test(body) || rand() >= ENGINE.flairShare) return body;
  const text = `${body}${set[Math.floor(rand() * set.length)]}`;
  return book.isShown(text) ? text : body;
}

/** 지금까지 이 둥지에 들른 무리(조회수, 12/12 가안). 사람마다 들르는 때(열린 뒤 몇 분)가 늘 같아요.
 *  minuteNo는 둥지가 열린 뒤 몇 번째 분이에요. 들어와 있는 사람(presenceOf)은 따로 seen으로 남겨요 */
export function visitorsOf(nestId: number, roster: readonly string[], minuteNo: number): string[] {
  return roster.filter((u) => visitMinuteOf(nestId, u) <= minuteNo);
}

/** 한 사람이 그 둥지에 처음 들르는 때(열린 뒤 몇 번째 분) */
export function visitMinuteOf(nestId: number, userId: string): number {
  const r = seeded(seedOf(`visit:${nestId}:${userId}`));
  if (r() < ENGINE.visitBurst) return Math.floor(r() * ENGINE.visitBurstMin);
  return Math.floor(-ENGINE.visitTauMin * Math.log(1 - r() * 0.999));
}

/** 열린 뒤 openMs 동안 들어와 있는 사람의 몫(arriveFloor → 1) */
export function arriveOf(openedAt: number, minute: number): number {
  const age = minute * MINUTE - openedAt;
  if (age >= ENGINE.openMs) return 1;
  return ENGINE.arriveFloor + (1 - ENGINE.arriveFloor) * Math.max(0, age / ENGINE.openMs);
}

/** 발언 직후 글의 at번째(둥지마다 섞은 순서). 글은 at을 글감 수로 나눈 나머지, 앞말 · 끝말 짝은 몫(그 글이 몇 번째로 나오는지)으로 골라요.
 *  그래서 서로 다른 at은 서로 다른 글이에요(몫이 짝 수보다 작으면). 부르는 쪽은 칸마다 다른 at을 줘요(planTick openCore).
 *  12/11: 전에는 분마다 5칸만 써서 한 분에 6줄 넘게 나오거나 바꿔 넣은 글이 겹치면 똑같은 글이 두 번 나왔어요(381번 14:02). */
export function openingAt(nestId: number, pool: readonly string[], book: EngineBook, at: number): string | null {
  if (pool.length === 0) return null;
  const order = shuffled(pool, seeded(seedOf(`opening:${nestId}`)));
  const c = at % order.length;
  const core = order[c];
  const openers = (book.openers ?? [""]).filter((o) => !lateOnly(o, book));
  const tails = book.tails && book.tails.length > 0 ? book.tails : [""];
  // 물음표로 끝난 글에는 띄어 쓴 끝말(웃음)만 붙여요('?.' 같은 모양이 되지 않게).
  const fit = core.endsWith("?") ? tails.filter((t) => t === "" || t.startsWith(" ")) : tails;
  const pairs: [string, string][] = [];
  for (const o of openers) for (const tl of fit) pairs.push([o, tl]);
  const shift = Math.floor(seeded(seedOf(`opening:${nestId}:${c}`))() * pairs.length);
  const [opener, tail] = pairs[(Math.floor(at / order.length) + shift) % pairs.length];
  const laugh = /[ㅋㅎ]$/.test(core) && /^ [ㅋㅎ]+$/.test(tail);
  return `${opener}${core}${laugh ? tail.trim() : tail}`;
}

/** 발언 직후(openMs 안)에 쓰지 않을 글인지: 이어 말하는 앞말 · 이미 대화가 오간 방에서 쓸 말(book.notEarly) */
export function lateOnly(text: string, book: EngineBook): boolean {
  return (book.notEarly ?? []).some((w) => text.includes(w));
}

/** 그날(서울 날짜)의 말썽 계정 */
export function troublemakersOf(now: number, users: readonly string[]): string[] {
  const day = new Date(now + 9 * 60 * MINUTE).toISOString().slice(0, 10);
  return shuffled(users, seeded(seedOf(`trouble:${day}`))).slice(0, ENGINE.troublemakers);
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

/** 둥지의 채팅 글감(앞말 · 끝말 붙이기 전). 순서는 상관없어요(chatAt이 둥지마다 섞어요) */
export function chatPoolOf(nest: EngineNest, book: EngineBook): string[] {
  const talk = byMarketCap(nest.stocks).slice(0, ENGINE.talkStocks).map((s) => s.name);
  const pool: string[] = [...book.plain, ...(book.casual ?? [])];
  for (const sector of nest.sectors)
    for (const t of book.sector) {
      const text = book.fill(t, { sector });
      if (text) pool.push(text);
    }
  for (const stock of talk)
    for (const t of book.stock) {
      const text = book.fill(t, { stock });
      if (text) pool.push(text);
    }
  const when = book.when ?? [];
  const did = book.did ?? [];
  const felt = book.felt ?? [];
  // 이름 자리는 그 둥지의 종목 · 섹터를 돌아가며 채워요.
  let k = 0;
  const add = (template: string) => {
    const stock = talk.length > 0 ? talk[k % talk.length] : null;
    const sector = nest.sectors.length > 0 ? nest.sectors[k % nest.sectors.length] : null;
    k++;
    const text = book.fill(template, { stock, sector });
    if (text) pool.push(text);
  };
  // 두 마디: '해 본 것 + 느낌'
  for (const d of did) for (const f of felt) add(`${d} ${f}`);
  // 세 마디: '언제 + 해 본 것 + 느낌'(일부만)
  let t = 0;
  for (const w of when)
    for (const d of did)
      for (const f of felt) if (t++ % ENGINE.threePartEvery === 0) add(`${w} ${d} ${f}`);
  return [...new Set(pool)];
}

/**
 * 둥지의 n번째 글(n은 0부터, 둥지마다 다른 순서). 글감 × 앞말 × 끝말 칸을 둥지 씨앗의 순열로 돌아서,
 * n이 칸 수보다 작으면 서로 다른 n은 서로 다른 글이에요.
 */
export function chatAt(nestId: number, pool: readonly string[], book: EngineBook, n: number): string | null {
  if (pool.length === 0) return null;
  const openers = book.openers && book.openers.length > 0 ? book.openers : [""];
  const tails = book.tails && book.tails.length > 0 ? book.tails : [""];
  // 앞말 · 끝말 짝: 덜 꾸민 짝부터 세워서 하루치에 필요한 만큼만 써요(꾸민 글이 너무 많지 않게).
  const pairs: [string, string][] = [];
  for (const o of openers) for (const tl of tails) pairs.push([o, tl]);
  pairs.sort((a, b) => (a[0] ? 1 : 0) + (a[1] ? 1 : 0) - ((b[0] ? 1 : 0) + (b[1] ? 1 : 0)));
  const need = Math.ceil((1440 * ENGINE.chatSlots) / pool.length);
  const decos = pairs.slice(0, Math.min(pairs.length, Math.max(1, need)));
  const size = pool.length * decos.length;
  const rand = seeded(seedOf(`order:${nestId}`));
  let step = 1 + Math.floor(rand() * (size - 1 || 1));
  while (gcd(step, size) !== 1) step = (step % size) + 1;
  const shift = Math.floor(rand() * size);
  const idx = (((n % size) * step) % size + shift) % size;
  const core = pool[idx % pool.length];
  const [opener, tail] = decos[Math.floor(idx / pool.length)];
  // 웃음으로 끝난 글에 웃음 끝말이면 띄우지 않고 이어요(ㅋㅋ + ㅋㅋ → ㅋㅋㅋㅋ).
  const laugh = /[ㅋㅎ]$/.test(core) && /^ [ㅋㅎ]+$/.test(tail);
  return `${opener}${core}${laugh ? tail.trim() : tail}`;
}

/** 가상 채팅 하나를 쓴 사람이 나중에 고칠지 · 지울지(글 번호가 씨앗). 고칠 글은 고친 글까지 정해요 */
export function changeFor(
  chat: RecentChat,
  book: EngineBook,
):
  | { kind: "edit"; at: number; body: string }
  | { kind: "delete"; at: number; repost?: { at: number; body: string } }
  | null {
  const rand = seeded(seedOf(`change:${chat.id}`));
  const r = rand();
  const posted = Date.parse(chat.at);
  // 오타로 끝에 붙은 자판 글자는 몇 초 뒤 떼어 고쳐요.
  const keys = book.typoKeys ?? [];
  if (chat.body && keys.some((k) => chat.body!.endsWith(k))) {
    const body = chat.body.slice(0, -1);
    if (book.isShown(body))
      return { kind: "edit", at: Math.floor(posted + between(rand, ENGINE.typoFixMs[0], ENGINE.typoFixMs[1])), body };
  }
  if (r < ENGINE.deleteShare) {
    const at = Math.floor(posted + between(rand, ENGINE.deleteDelayMs[0], ENGINE.deleteDelayMs[1]));
    const again = chat.body && rand() < ENGINE.repostShare;
    return again
      ? { kind: "delete", at, repost: { at: Math.floor(at + between(rand, ENGINE.repostDelayMs[0], ENGINE.repostDelayMs[1])), body: chat.body! } }
      : { kind: "delete", at };
  }
  const addons = book.editAddons ?? [];
  if (r < ENGINE.deleteShare + ENGINE.editShare && chat.body && addons.length > 0) {
    const body = `${chat.body}${addons[Math.floor(rand() * addons.length)]}`;
    if (!book.isShown(body)) return null;
    return { kind: "edit", at: Math.floor(posted + between(rand, ENGINE.editDelayMs[0], ENGINE.editDelayMs[1])), body };
  }
  return null;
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
    const roster = rosterOf(nest.id, users, nest.sectors, book.profileOf);
    const present = presenceOf(nest.id, roster, minute, book.profileOf, openedAt);
    // 말하는 사람은 들어와 있는 사람에서 먼저(모자라면 무리에서)
    const who = shuffled(present.length >= 2 ? present : roster, rand);
    let w = 0;
    const nextUser = () => who[w++ % who.length];

    // 채팅: 둥지가 열린 뒤 몇 번째 분 · 그 분의 몇 번째 글인지로 글을 골라 같은 글이 다시 나오지 않게(chatAt)
    const chats = Math.min(
      ENGINE.chatSlots,
      countOf(rand, between(rand, ENGINE.chatPerMin[0], ENGINE.chatPerMin[1]) * pace),
    );
    const useCompose = (book.when?.length ?? 0) > 0;
    const pool = useCompose ? chatPoolOf(nest, book) : [];
    const write = useCompose ? null : chatWriter(nest, book, rand);
    const minuteNo = Math.max(0, minute - Math.floor(openedAt / MINUTE));
    const spoke: string[] = [];
    // 대화는 몇 군데에 몰려요(나머지는 고르게).
    const centers = Array.from({ length: intBetween(rand, ENGINE.clusters[0], ENGINE.clusters[1]) }, at);
    const chatTime = () => {
      if (rand() >= ENGINE.clusterShare) return at();
      const c = centers[Math.floor(rand() * centers.length)];
      return Math.floor(Math.min(hi - 1, Math.max(lo, c + (rand() - 0.5) * 2 * ENGINE.clusterSpreadMs)));
    };
    // 관심 종목 이름이 든 글은 그 종목에 관심 있는 사람이 먼저 써요.
    const talkNames = byMarketCap(nest.stocks)
      .slice(0, ENGINE.talkStocks)
      .map((s) => book.fill("{stock}", { stock: s.name }) ?? s.name);
    const speakerFor = (body: string) => {
      const k = talkNames.findIndex((name) => name && body.includes(name));
      if (k >= 0 && book.flairs) {
        const fan = who.find((u) => !spoke.includes(u) && personaOf(u, book).interest === k);
        if (fan) return fan;
      }
      return nextUser();
    };
    const typoKeys = book.typoKeys ?? [];
    // 반말 · 혼잣말인 사람은 그 묶음에서 골라요(둥지마다 순서를 섞고 앞말 · 끝말을 붙여요. 혼잣말은 앞말 없이).
    const banmalPool = book.banmal && book.banmal.length > 0 ? talkPoolOf(nest, book.banmal, book) : [];
    const selfPool = book.self && book.self.length > 0 ? talkPoolOf(nest, book.self, book) : [];
    const selfBook: EngineBook = { ...book, openers: [""] };
    // 발언 직후(열린 뒤 openMs 안): 처음 몇 분은 '발언 직후 글'만, 그 뒤는 섞어요. 이어 말하는 글은 쓰지 않아요.
    const early = now - openedAt < ENGINE.openMs;
    const openingPool = early && book.opening && book.opening.length > 0 ? talkPoolOf(nest, book.opening, book) : [];
    // 발언 직후 글 번호: 분마다 chatSlots칸(한 분의 채팅 위 끝)이라 서로 다른 칸은 서로 다른 글이에요.
    // 바꿔 넣는 글(이어 말하는 글 대신)은 그 뒤 칸(+ 10분치)을 써서 보통 칸과 겹치지 않아요.
    // 칸마다 다른 번호: 앞 openStride칸은 분마다 openStride씩 넘기고(같은 글은 몇 분 지나야 다시 나와요),
    // 그보다 많은 칸과 바꿔 넣는 글은 따로 떨어진 번호를 써요(서로 겹치지 않게).
    const openCore = (i: number, swap = false) =>
      swap
        ? 2000 + minuteNo * ENGINE.chatSlots + i
        : i < ENGINE.openStride
          ? minuteNo * ENGINE.openStride + i
          : 1000 + minuteNo * ENGINE.chatSlots + i;
    for (let i = 0; i < chats; i++) {
      const n = minuteNo * ENGINE.chatSlots + i;
      const opening = openingPool.length > 0 && (minuteNo < ENGINE.openOnlyMin || rand() < ENGINE.openShare);
      let core = opening
        ? openingAt(nest.id, openingPool, book, openCore(i))
        : write
          ? write()
          : chatAt(nest.id, pool, book, n);
      if (!core || !book.isShown(core)) continue;
      const userId = speakerFor(core);
      const { register } = personaOf(userId, book);
      if (!opening) {
        if (register === "banmal" && banmalPool.length > 0) core = chatAt(nest.id * 31 + 1, banmalPool, book, n) ?? core;
        else if (register === "self" && selfPool.length > 0) core = chatAt(nest.id * 31 + 2, selfPool, selfBook, n) ?? core;
        if (openingPool.length > 0 && lateOnly(core, book))
          core = openingAt(nest.id, openingPool, book, openCore(i, true)) ?? core;
      }
      if (!book.isShown(core) || (early && lateOnly(core, book))) continue;
      let body = book.flairs ? dressFor(core, userId, book, rand) : core;
      if (typoKeys.length > 0 && rand() < ENGINE.typoShare) {
        const typo = `${body}${typoKeys[Math.floor(rand() * typoKeys.length)]}`;
        if (book.isShown(typo)) body = typo;
      }
      spoke.push(userId);
      actions.push({ kind: "chat", at: chatTime(), nestId: nest.id, userId, body });
    }

    // 몇 명이 함께 나누는 대화(대본): 들어와 있는 사람 가운데 서로 다른 사람이 몇 초 간격으로 차례로 말해요.
    // 열린 뒤 두 번째 분에는 발언 직후 대화 하나를 꼭 올려요(12/11, 가안).
    const openingThread =
      minuteNo === 1 && early && book.openingThreads && book.openingThreads.length > 0
        ? book.openingThreads[nest.id % book.openingThreads.length]
        : null;
    if (openingThread || (book.threads && book.threads.length > 0 && rand() < ENGINE.threadPerMin * pace)) {
      const threads = book.threads ?? [];
      const order = shuffled(
        threads.map((_, k) => k),
        seeded(seedOf(`threads:${nest.id}`)),
      );
      const script = openingThread ?? threads[order[minuteNo % order.length]];
      const roles = Math.max(...script.map((t) => t.who)) + 1;
      const cast = shuffled(present.length >= roles ? present : roster, rand).slice(0, roles);
      const talk = byMarketCap(nest.stocks).slice(0, ENGINE.talkStocks);
      const slots = {
        stock: talk.length > 0 ? talk[Math.floor(rand() * talk.length)].name : null,
        sector: nest.sectors.length > 0 ? nest.sectors[Math.floor(rand() * nest.sectors.length)] : null,
      };
      const avgGap = (ENGINE.threadGapMs[0] + ENGINE.threadGapMs[1]) / 2;
      let t = Math.floor(lo + rand() * Math.max(0, hi - lo - avgGap * (script.length - 1)));
      if (cast.length === roles) {
        for (let k = 0; k < script.length; k++) {
          if (k > 0) t += Math.floor(between(rand, ENGINE.threadGapMs[0], ENGINE.threadGapMs[1]));
          if (t >= hi) break;
          const body = book.fill(script[k].text, slots);
          // 한 마디라도 이름이 없거나 걸리면 그 대화는 거기서 멈춰요(앞뒤가 안 맞는 대화를 남기지 않게).
          if (!body || !book.isShown(body)) break;
          const userId = cast[script[k].who];
          spoke.push(userId);
          actions.push({ kind: "chat", at: t, nestId: nest.id, userId, body });
        }
      }
    }

    // 말썽 계정: 가끔 걸리는 글을 보내요(둥지 지킴이가 실제 규칙대로 가리고 조치해요).
    if (book.flagged && book.flagged.length > 0 && rand() < ENGINE.troublePerMin * scale * span) {
      const inRoster = new Set(roster);
      const bad = troublemakersOf(now, users).filter((u) => inRoster.has(u));
      if (bad.length > 0) {
        const userId = bad[Math.floor(rand() * bad.length)];
        spoke.push(userId);
        actions.push({ kind: "chat", at: at(), nestId: nest.id, userId, body: book.flagged[Math.floor(rand() * book.flagged.length)] });
      }
    }

    // 말썽 장면(12/10 오후, 가안): 도배 · 어그로 · 시비. 다른 활동의 순서가 바뀌지 않게 따로 씨앗을 써요.
    actions.push(...planScenes({ nest, book, users, now, minute, roster, present, lo, hi, pace }));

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

      // 가상 종목방 글: 둥지에 나온 모든 종목방에 넣어요(시가총액 위쪽 종목은 더 자주, 12/10 동동 요청).
      // 빈도를 바꿔도 다른 활동(하트 · 스크랩)의 순서가 바뀌지 않게 따로 씨앗을 써요.
      const roomRand = seeded(seedOf(`rooms:${nest.id}:${minute}`));
      ranked.forEach((stock, k) => {
        const mean = (k < ENGINE.talkStocks ? ENGINE.roomPerMin : ENGINE.roomRestPerMin) * pace;
        const rooms = countOf(roomRand, mean);
        for (let i = 0; i < rooms; i++) {
          const useName = roomRand() < 0.5 && book.roomStock.length > 0;
          const body = useName
            ? book.fill(book.roomStock[Math.floor(roomRand() * book.roomStock.length)], { stock: stock.name })
            : book.roomPlain.length > 0
              ? book.roomPlain[Math.floor(roomRand() * book.roomPlain.length)]
              : null;
          if (body && book.isShown(body))
            actions.push({
              kind: "room",
              at: Math.floor(between(roomRand, lo, hi)),
              nestId: nest.id,
              stockId: stock.id,
              userId: nextUser(),
              body,
            });
        }
      });
    }

    // 하트 · 스크랩(DB가 한 사람 1번을 지켜요. 이미 누른 사람이면 건너뛰어요)
    const hearts = countOf(rand, ENGINE.heartPerMin * pace);
    for (let i = 0; i < hearts; i++) actions.push({ kind: "like", at: at(), nestId: nest.id, userId: nextUser() });
    const scraps = countOf(rand, ENGINE.scrapPerMin * pace);
    for (let i = 0; i < scraps; i++) actions.push({ kind: "scrap", at: at(), nestId: nest.id, userId: nextUser() });
    const unhearts = countOf(rand, ENGINE.unheartPerMin * pace);
    for (let i = 0; i < unhearts; i++) actions.push({ kind: "unlike", at: at(), nestId: nest.id, count: 1 });

    // 들어와 있음: 이 분에 들어와 있는 사람과 이 바퀴에 활동하는 사람(바퀴 처음에 한 번)
    const acting = actions.filter((a) => a.nestId === nest.id && "userId" in a).map((a) => (a as { userId: string }).userId);
    actions.push({ kind: "seen", at: lo, nestId: nest.id, userIds: [...new Set([...present, ...spoke, ...acting])] });
    // 들렀다 간 사람(조회수만, 12/12 가안). 들어와 있는 사람과 겹쳐도 DB가 한 사람 1번만 세요
    const visitors = visitorsOf(nest.id, roster, minuteNo);
    if (visitors.length > 0) actions.push({ kind: "view", at: lo, nestId: nest.id, userIds: visitors });
  }

  // 닫힌 둥지는 건드리지 않아요(12/10 석이 요청: 닫힌 둥지의 신호 · 투표 결과 · 하트 · 스크랩 수는 그대로).
  // 12/10 새벽에는 바퀴마다 닫힌 둥지 몇 개의 하트를 더하거나 거뒀어요.

  // 모이 · 고치기 · 지우기: 지난 바퀴들에 보낸 가상 채팅마다 글 번호로 정해 두고, 이 바퀴 안에 오는 것만 해요.
  const open = new Map(input.nests.map((n) => [n.id, Date.parse(n.closesAt)]));
  const rosters = new Map<number, string[]>();
  const sectorsOf = new Map(input.nests.map((n) => [n.id, n.sectors]));
  const rosterFor = (id: number) => {
    if (!rosters.has(id)) rosters.set(id, rosterOf(id, users, sectorsOf.get(id), book.profileOf));
    return rosters.get(id)!;
  };
  const inTick = (t: number, closesAt: number) => t >= start && t < windowEnd && t < closesAt - 1_000;
  for (const c of input.recent) {
    const closesAt = open.get(c.nestId);
    if (closesAt === undefined) continue;
    const change = changeFor(c, book);
    if (change && inTick(change.at, closesAt)) {
      if (change.kind === "edit")
        actions.push({ kind: "edit", at: change.at, nestId: c.nestId, messageId: c.id, userId: c.userId, body: change.body });
      else actions.push({ kind: "delete", at: change.at, nestId: c.nestId, messageId: c.id, userId: c.userId });
    }
    // 지운 글 일부는 몇 초 뒤 같은 글로 다시 올려요(오타 자판 글자는 떼고). 지운 바퀴와 다른 바퀴일 수도 있어요.
    const again = change?.kind === "delete" ? change.repost : undefined;
    if (again && inTick(again.at, closesAt)) {
      const body = (book.typoKeys ?? []).some((k) => again.body.endsWith(k)) ? again.body.slice(0, -1) : again.body;
      if (book.isShown(body)) actions.push({ kind: "chat", at: again.at, nestId: c.nestId, userId: c.userId, body });
    }
    // 지울 글에는 모이를 주지 않아요.
    if (change?.kind === "delete") continue;
    for (const f of feedsFor(c, rosterFor(c.nestId))) {
      if (inTick(f.at, closesAt))
        actions.push({ kind: "feed", at: f.at, nestId: c.nestId, messageId: c.id, userId: f.userId });
    }
  }

  // 04 '실시간 인기 채팅방'의 종목방(둥지와 상관없이, 12/10 석이 요청)
  actions.push(...planHotRooms(input));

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
type SceneInput = {
  nest: EngineNest;
  book: EngineBook;
  users: readonly string[];
  now: number;
  minute: number;
  roster: readonly string[];
  present: readonly string[];
  lo: number;
  hi: number;
  pace: number;
};

/**
 * 말썽 장면 한 둥지 · 한 분(12/10 오후 석이 요청, 빈도는 가안). 말썽은 늘 그날의 말썽 계정(`troublemakersOf`)이 해요.
 * - 도배: 같은 글을 4~6번 1.3~3초 간격으로(세 번째부터 '같은 글 되풀이'로 가려짐), 또는 한 글 안 반복 도배 2~3번.
 * - 어그로: 비꼬는 글 하나와 0~2명의 답. 규칙을 통과한 글은 절반쯤 다른 사람 셋이 신고해요.
 * - 시비: 대본(0 말썽 계정 · 1 받는 사람 · 2 말리는 사람). reported 마디는 셋이 신고하고, flag 마디는 규칙이 가려요.
 * 장면 글은 모두 `quiet`라 모이 · 고치기 · 지우기를 하지 않아요.
 */
export function planScenes(input: SceneInput): EngineAction[] {
  const { nest, book, users, now, minute, roster, present, lo, hi, pace } = input;
  const out: EngineAction[] = [];
  const rand = seeded(seedOf(`scenes:${nest.id}:${minute}`));
  const inRoster = new Set(roster);
  const bad = troublemakersOf(now, users).filter((u) => inRoster.has(u));
  if (bad.length === 0) return out;
  const badSet = new Set(bad);
  const others = shuffled((present.length >= 4 ? present : roster).filter((u) => !badSet.has(u)), rand);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const talk = byMarketCap(nest.stocks).slice(0, ENGINE.talkStocks);
  const slots = () => ({
    stock: talk.length > 0 ? pick(talk).name : null,
    sector: nest.sectors.length > 0 ? pick(nest.sectors) : null,
  });
  const gap = (g: readonly [number, number]) => Math.floor(between(rand, g[0], g[1]));
  const startFor = (spanMs: number) => Math.floor(lo + rand() * Math.max(0, hi - lo - spanMs));
  const chat = (at: number, userId: string, body: string, reportBy?: string[]) => {
    if (at >= hi) return false;
    out.push({ kind: "chat", at, nestId: nest.id, userId, body, quiet: true, ...(reportBy ? { reportBy } : {}) });
    return true;
  };

  // 도배
  if (book.spam && book.spam.length > 0 && rand() < ENGINE.spamPerMin * pace) {
    const userId = pick(bad);
    const one = book.spamOne && book.spamOne.length > 0 && rand() < ENGINE.spamOneShare;
    const body = one ? pick(book.spamOne!) : book.fill(pick(book.spam), slots());
    const shownOk = one || (body !== null && book.isShown(body));
    const n = one ? intBetween(rand, 2, 3) : intBetween(rand, ENGINE.spamCount[0], ENGINE.spamCount[1]);
    // 종목 이름 자체가 걸리면(드물게) 그 도배는 건너뛰어요.
    if (body && shownOk) {
      let t = startFor(n * ENGINE.spamGapMs[1] + ENGINE.sceneGapMs[1]);
      for (let k = 0; k < n; k++) {
        if (k > 0) t += gap(ENGINE.spamGapMs);
        if (!chat(t, userId, body)) break;
      }
      if (book.spamReplies && book.spamReplies.length > 0 && others.length > 0)
        chat(t + gap(ENGINE.sceneGapMs), others[0], pick(book.spamReplies));
    }
  }

  // 어그로
  if (book.troll && book.troll.length > 0 && rand() < ENGINE.trollPerMin * pace) {
    const userId = pick(bad);
    const line = pick(book.troll);
    const reportBy =
      !line.flag && rand() < ENGINE.trollReportShare && others.length >= ENGINE.reporters
        ? others.slice(1, 1 + ENGINE.reporters)
        : undefined;
    let t = startFor(3 * ENGINE.sceneGapMs[1]);
    if (chat(t, userId, line.text, reportBy) && book.trollReplies && book.trollReplies.length > 0) {
      const replies = intBetween(rand, ENGINE.trollReplies[0], ENGINE.trollReplies[1]);
      for (let k = 0; k < replies && k < others.length; k++) {
        t += gap(ENGINE.sceneGapMs);
        if (!chat(t, others[k], book.trollReplies[(k + Math.floor(rand() * 7)) % book.trollReplies.length])) break;
      }
    }
  }

  // 시비
  if (book.fights && book.fights.length > 0 && rand() < ENGINE.fightPerMin * pace && others.length >= 2) {
    const script = pick(book.fights);
    const cast = [pick(bad), others[0], others[1]];
    const reporters = others.slice(0, ENGINE.reporters);
    const fill = slots();
    let t = startFor(script.length * ENGINE.sceneGapMs[1]);
    for (let k = 0; k < script.length; k++) {
      if (k > 0) t += gap(ENGINE.sceneGapMs);
      const body = book.fill(script[k].text, fill);
      // 걸리지 않을 마디가 이름 때문에 걸리면 거기서 멈춰요(앞뒤가 안 맞는 다툼을 남기지 않게).
      if (!body || (!script[k].flag && !book.isShown(body))) break;
      // 신고는 시비를 본 사람들이 해요(말썽 계정 자신은 빼요).
      if (!chat(t, cast[script[k].who], body, script[k].reported ? reporters : undefined)) break;
    }
  }
  return out;
}

export function planBurst(input: BurstInput): Extract<EngineAction, { kind: "chat" }>[] {
  const { now, nest, book } = input;
  if (input.users.length < 2) return [];
  const rand = seeded(seedOf(`burst:${nest.id}:${now}`));
  const closesAt = Date.parse(nest.closesAt);
  const end = Math.min(now + BURST.ms, closesAt - 1_000);
  if (!(end > now)) return [];

  const people = shuffled(rosterOf(nest.id, input.users, nest.sectors, book.profileOf), rand).slice(0, intBetween(rand, BURST.users[0], BURST.users[1]));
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

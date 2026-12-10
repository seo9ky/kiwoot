// 05 열린 둥지 · 06 실시간 채팅 화면이 쓰는 작은 계산(서버·브라우저 둘 다). 시험: room.test.mjs

// 채팅 프로필 그림(12/7 석이 요청): 피그마 '프로필 그림 원본'의 새 얼굴 13장 가운데 초록 풀
// 바탕 4장(bird-10~13)을 빼고 9장, '프로필 그림 추가 · 새 얼굴 20종(12/7)' 프레임의 21장
// (face-01~21)을 더해 30장이에요. 모두 생성 이미지를 96px로 자른 것이에요.
// 이용자 정보는 쓰지 않고 닉네임으로만 골라요.
const OLD_FACES = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(
  (i) => `/figma/06/bird-${String(i).padStart(2, "0")}.jpg`,
);
const NEW_FACES = Array.from(
  { length: 21 },
  (_, i) => `/figma/06/face-${String(i + 1).padStart(2, "0")}.jpg`,
);
export const AVATARS: readonly string[] = [...OLD_FACES, ...NEW_FACES];

// 12/7까지 프로필을 만든 사람(DB profiles 11명)은 서로 겹치지 않게 정해 둬요.
// 전 그림이 풀 바탕이 아니고 겹치지 않던 5명은 그대로, 나머지 6명(풀 바탕 2 · 겹침 4)은
// 새 얼굴 21장에서 무작위로 골랐어요.
export const FIXED_AVATARS: Readonly<Record<string, string>> = {
  소심한개미: "/figma/06/bird-07.jpg",
  출근길시황: "/figma/06/bird-04.jpg",
  느긋한거북이: "/figma/06/bird-05.jpg",
  커피한잔개미: "/figma/06/bird-09.jpg",
  공부하는개미: "/figma/06/bird-03.jpg",
  새내기주주: "/figma/06/face-09.jpg",
  장기투자곰: "/figma/06/face-06.jpg",
  배당좋아: "/figma/06/face-03.jpg",
  퇴근후차트: "/figma/06/face-02.jpg",
  아침시황러: "/figma/06/face-07.jpg",
  시험새: "/figma/06/face-05.jpg",
  // 옛 닉네임(DB 변경 27번 전). 27번을 적용한 뒤에도 그대로 둬도 돼요.
  둥지새1050: "/figma/06/bird-05.jpg",
  둥지새1338: "/figma/06/face-06.jpg",
  둥지새1888: "/figma/06/bird-07.jpg",
  둥지새5695: "/figma/06/face-03.jpg",
  둥지새6272: "/figma/06/bird-03.jpg",
  둥지새6591: "/figma/06/bird-09.jpg",
  둥지새7967: "/figma/06/face-02.jpg",
  둥지새8141: "/figma/06/bird-04.jpg",
  둥지새8277: "/figma/06/face-09.jpg",
  둥지새8983: "/figma/06/face-07.jpg",
};

// 새로 오는 사람은 위 11명이 쓰지 않는 19장에서 닉네임으로 골라요(앞 사람들과는 안 겹쳐요).
const TAKEN = new Set(Object.values(FIXED_AVATARS));
export const FREE_AVATARS: readonly string[] = AVATARS.filter((a) => !TAKEN.has(a));

// 가입할 때 고르는 그림(12/7 석이 요청): 새 얼굴 21장만. DB profiles.avatar에 'face-01' 꼴로 남아요.
export const PICKABLE_FACES: readonly string[] = Array.from(
  { length: 21 },
  (_, i) => `face-${String(i + 1).padStart(2, "0")}`,
);

export function isFaceKey(key: unknown): key is string {
  return typeof key === "string" && PICKABLE_FACES.includes(key);
}

export function faceSrc(key: string): string {
  return `/figma/06/${key}.jpg`;
}

// 가입할 때 그림을 고르지 않은 사람의 기본 프로필 그림(12/10 석이 요청, 피그마 04의 기본 프로필 그림).
// DB profile_avatars()는 그런 사람에게 'default'를 돌려줘요(DB 변경 39번).
export const DEFAULT_AVATAR_KEY = "default";
export const DEFAULT_AVATAR_SRC = "/figma/04/profile-default-44.svg";

// 고른 그림이 있으면 그것, 가입했지만 고르지 않았으면 기본 그림, 그 밖에는 닉네임으로 골라요.
export function avatarFor(nickname: string, chosen?: string | null): string {
  if (chosen === DEFAULT_AVATAR_KEY) return DEFAULT_AVATAR_SRC;
  return isFaceKey(chosen) ? faceSrc(chosen) : birdAvatar(nickname);
}

// 영웅문S# 기존 영역(04 커뮤니티 탭과 그 목록 · 토론 글)의 시연용 프로필 가운데 그림이 없는 사람의 그림(12/10 석이 요청).
// 전에는 모두 같은 기본 프로필 그림이었어요. 새 얼굴 21장에서 이름으로 골라, 같은 이름은 어느 화면에서나 같은 그림이에요
// (무작위로 뽑으면 서버와 브라우저가 다른 그림을 그려요). 시연용 값이고 실제 이용자의 그림이 아니에요.
// 시작값 38은 지금 시연용 목록(토론 · 급상승 · 트레이더 · 인기 프로필 · 댓글)에서 한 목록 안에 같은 그림이 겹치지 않는 값이에요.
export function hostFace(name: string): string {
  let h = 38;
  for (const ch of name) h = (h * 131 + ch.codePointAt(0)!) >>> 0;
  return faceSrc(PICKABLE_FACES[h % PICKABLE_FACES.length]);
}

export function birdAvatar(nickname: string): string {
  const fixed = FIXED_AVATARS[nickname];
  if (fixed) return fixed;
  let h = 0;
  for (const ch of nickname) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return FREE_AVATARS[h % FREE_AVATARS.length];
}

// 신호 막대(피그마 05): 폭 80px 안에 하락 · 무반응 · 상승 칸을 건수만큼 나눠요.
// 건수가 0인 칸은 그리지 않고, 칸 사이는 2px씩 띄워요. 피그마의 줄들과 같은 폭이 나와요
// (1·2·3 → 13·25·38, 0·4·2 → 52·26).
export const BAR_WIDTH = 80;
export const BAR_GAP = 2;

export type BarPart = { kind: "down" | "none" | "up"; width: number };

// 큰 나머지 방식: 칸마다 내림한 폭을 주고, 남는 px은 나머지가 큰 칸부터 1px씩 줘요.
// - 하락과 상승 건수가 같으면 둘이 함께 받거나 함께 안 받아요(한쪽만 길어지지 않게).
// - 나머지가 같으면 무반응 칸, 그다음 건수가 많은 칸이 먼저예요.
// - 하락 = 상승이고 무반응이 없는데 남는 px이 홀수면 그 1px은 칸 사이 틈에 둬요.
//   그래서 그리는 쪽은 막대 상자에 justify-between을 써요(08 카드의 36px · 틈 1px에서만 생겨요).
// 08 둥지 목록 카드의 작은 막대는 폭 36px · 틈 1px로 같은 계산을 써요.
export function signalBar(
  down: number,
  none: number,
  up: number,
  width: number = BAR_WIDTH,
  gap: number = BAR_GAP,
): BarPart[] {
  const parts = (
    [
      ["down", down],
      ["none", none],
      ["up", up],
    ] as const
  ).filter(([, n]) => n > 0);
  const total = parts.reduce((s, [, n]) => s + n, 0);
  if (total === 0) return [];
  const room = width - gap * (parts.length - 1);
  const base = parts.map(([, n]) => Math.floor((n * room) / total));
  const rest = parts.map(([, n]) => (n * room) % total);
  const left = room - base.reduce((s, w) => s + w, 0);
  const pair =
    down > 0 && down === up
      ? [
          parts.findIndex(([k]) => k === "down"),
          parts.findIndex(([k]) => k === "up"),
        ]
      : null;
  const extra = pickExtra(parts, rest, left, pair);
  return parts.map(([kind], i) => ({
    kind,
    width: base[i] + (extra.includes(i) ? 1 : 0),
  }));
}

// 남는 px을 받을 칸 고르기(칸은 많아야 3개라 모든 짝을 견줘요).
function pickExtra(
  parts: readonly (readonly ["down" | "none" | "up", number])[],
  rest: number[],
  left: number,
  pair: number[] | null,
): number[] {
  let best: number[] = [];
  let bestKey: number[] = [-1];
  for (let mask = 0; mask < 1 << parts.length; mask++) {
    const pick = parts.map((_, i) => i).filter((i) => mask & (1 << i));
    if (pick.length > left) continue;
    if (pair && pick.includes(pair[0]) !== pick.includes(pair[1])) continue;
    const key = [
      pick.length,
      pick.reduce((s, i) => s + rest[i], 0),
      pick.some((i) => parts[i][0] === "none") ? 1 : 0,
      pick.reduce((s, i) => s + parts[i][1], 0),
    ];
    if (greater(key, bestKey)) {
      best = pick;
      bestKey = key;
    }
  }
  return best;
}

function greater(a: number[], b: number[]): boolean {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? -1;
    const y = b[i] ?? -1;
    if (x !== y) return x > y;
  }
  return false;
}

const SEOUL = "Asia/Seoul";

function seoulParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SEOUL,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    mm: get("month"),
    dd: get("day"),
    hh: get("hour"),
    mi: get("minute"),
  };
}

// 채팅 시각 "09:12"(서울 시간)
export function chatTime(iso: string): string {
  const p = seoulParts(iso);
  return `${p.hh}:${p.mi}`;
}

// 게시물 시각 "12/02 09:12"(서울 시간)
export function postTime(iso: string): string {
  const p = seoulParts(iso);
  return `${p.mm}/${p.dd} ${p.hh}:${p.mi}`;
}

// 열린 둥지 게시물의 시각(12/10 석이 요청, 영웅문S# 알리미 게시물의 '5시간 전' 모양):
// 1분 안 '방금 전', 1시간 안 'N분 전', 하루 안 'N시간 전', 그 뒤 'N일 전'. 앞날(시계 차이)은 '방금 전'.
export function agoLabel(iso: string, now: number): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

// 닫힐 때까지 남은 시간 "23시간 31분". 지났으면 null.
export function leftLabel(closesAt: string, now: number): string | null {
  const ms = new Date(closesAt).getTime() - now;
  if (ms <= 0) return null;
  const minutes = Math.floor(ms / 60000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}

// 채팅 시트 머리의 남은 시간 "23:31:05"(초까지, 매초 줄어요). 다 지나면 null.
export function leftClock(closesAt: string, now: number): string | null {
  const ms = new Date(closesAt).getTime() - now;
  if (ms <= 0) return null;
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${h}:${two(m)}:${two(s)}`;
}

// 둘로 나누기(큰 나머지 방식): a · b를 합 room에 맞춰 나눠요. 남는 1은 나머지가 큰 쪽,
// 나머지가 같으면 수가 큰 쪽이 받아요(오른다 · 내린다 어느 쪽으로도 늘 기울지 않게).
// 수도 같은데 1이 남으면(합이 홀수) 아무도 받지 않아요.
function splitTwo(a: number, b: number, room: number): [number, number] {
  const total = a + b;
  let x = Math.floor((a * room) / total);
  let y = Math.floor((b * room) / total);
  if (x + y < room) {
    const ra = (a * room) % total;
    const rb = (b * room) % total;
    if (ra > rb || (ra === rb && a > b)) x += 1;
    else if (rb > ra || (ra === rb && b > a)) y += 1;
  }
  return [x, y];
}

// 투표 비율(피그마 05-2 · 07). 투표는 이용자의 생각이라 신호 건수와 따로 세요.
// 큰 나머지 방식이라 둘을 더하면 늘 100이에요. 표가 없으면 null.
export function votePercent(
  up: number,
  down: number,
): { up: number; down: number } | null {
  const total = up + down;
  if (total <= 0) return null;
  const [upPct, downPct] = splitTwo(up, down, 100);
  return { up: upPct, down: downPct };
}

// 투표 막대 폭: width 안에 내린다 · 오른다를 비율만큼(사이 2px). 0%인 쪽은 그리지 않고,
// 0%가 아닌 쪽은 1px 이상이에요.
export function voteBar(
  downPct: number,
  width: number,
): { down: number; up: number } {
  if (downPct <= 0) return { down: 0, up: width };
  if (downPct >= 100) return { down: width, up: 0 };
  const room = width - BAR_GAP;
  let [down, up] = splitTwo(downPct, 100 - downPct, room);
  if (down < 1) [down, up] = [1, up - 1];
  if (up < 1) [down, up] = [down - 1, 1];
  return { down, up };
}

// 둥지 주소의 번호: 1부터 시작하는 숫자만(1e3 · 0x1A · 0 · 음수 · 아주 큰 수는 받지 않아요).
export function parseNestId(raw: string): number | null {
  if (!/^[1-9][0-9]{0,15}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

// 비슷한 과거 발언을 어디까지 넓혀 찾았는지(nest_sectors.match_level, report/similar.py LEVEL_KEYS).
// 섹터는 늘 같아요. 0 = 주제·방향·단계·인물까지 같은 '같은 유형'이라 밝힐 것이 없어요.
export const WIDENED_TEXT: Record<number, string> = {
  1: "단계를 넓혀 찾음",
  2: "단계·인물을 넓혀 찾음",
  3: "섹터·방향만 같은 발언으로 넓혀 찾음",
};

// 종목 시트 '과거 신호' 머리의 말: 0단계면 피그마 그대로 '같은 유형 발언', 넓혔으면 '비슷한 발언'.
export function similarLabel(level: number | null): string {
  return level === 0 ? "같은 유형 발언" : "비슷한 발언";
}

// 05 · 07 종목 카드 아래에 밝히는 줄: 넓혀 찾은 섹터는 단계마다 한 줄, 근거가 모자란 섹터도 한 줄.
export function widenedNotes(
  sectors: { name: string; matchLevel: number | null }[],
  minCases: number,
): string[] {
  const notes: string[] = [];
  for (const level of [1, 2, 3]) {
    const names = sectors
      .filter((s) => s.matchLevel === level)
      .map((s) => s.name);
    if (names.length) notes.push(`${names.join(" · ")}: ${WIDENED_TEXT[level]}`);
  }
  const none = sectors.filter((s) => s.matchLevel === null).map((s) => s.name);
  if (none.length)
    notes.push(
      `${none.join(" · ")}: 근거 부족(비슷한 발언 ${minCases}건 미만)이라 종목을 빼요`,
    );
  return notes;
}

// 종목 시트 '과거 신호'의 점(사례 하나에 점 하나). 칸이 좁아 5개까지 그리고 넘으면 '+'를 붙여요.
export const DOT_MAX = 5;

export function signalDots(n: number): { dots: number; more: boolean } {
  return { dots: Math.min(Math.max(n, 0), DOT_MAX), more: n > DOT_MAX };
}

// 종목 시트 종목방 칸의 종가 글(12/10): 국내는 '205,500원', 해외는 달러 값이라 '$123.45'.
// 값은 DB(prices_daily)의 종가 그대로이고 환율로 바꾸지 않아요. 해외 종가는 DB에 소수 넷째 자리까지
// 있어서(12/10 DB 읽기) 둘째 자리까지는 0으로 채우고 넷째 자리까지 그대로 보여요(가안).
export function closeText(close: number, domestic: boolean): string {
  if (domestic)
    return `${close.toLocaleString("ko-KR", { maximumFractionDigits: 0 })}원`;
  return `$${close.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

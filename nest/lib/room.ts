// 05 열린 둥지 · 06 실시간 채팅 화면이 쓰는 작은 계산(서버·브라우저 둘 다). 시험: room.test.mjs

// 채팅 프로필 그림: 피그마 '프로필 그림 원본'의 새 얼굴 13장(생성 이미지)을 잘라 둔 것.
// 닉네임마다 늘 같은 그림이 나오게 닉네임으로 고르고, 이용자 정보는 쓰지 않아요.
export const BIRD_COUNT = 13;

export function birdAvatar(nickname: string): string {
  let h = 0;
  for (const ch of nickname) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return `/figma/06/bird-${String((h % BIRD_COUNT) + 1).padStart(2, "0")}.jpg`;
}

// 신호 막대(피그마 05): 폭 80px 안에 하락 · 무반응 · 상승 칸을 건수만큼 나눠요.
// 건수가 0인 칸은 그리지 않고, 칸 사이는 2px씩 띄워요. 피그마의 줄들과 같은 폭이 나와요
// (1·2·3 → 13·25·38, 0·4·2 → 52·26).
export const BAR_WIDTH = 80;
export const BAR_GAP = 2;

export type BarPart = { kind: "down" | "none" | "up"; width: number };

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
  const out: BarPart[] = [];
  let used = 0;
  parts.forEach(([kind, n], i) => {
    const width =
      i === parts.length - 1 ? room - used : Math.round((n * room) / total);
    used += width;
    out.push({ kind, width });
  });
  return out;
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

// 닫힐 때까지 남은 시간 "23시간 31분". 지났으면 null.
export function leftLabel(closesAt: string, now: number): string | null {
  const ms = new Date(closesAt).getTime() - now;
  if (ms <= 0) return null;
  const minutes = Math.floor(ms / 60000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}

// 투표 비율(피그마 05-2 · 07). 투표는 이용자의 생각이라 신호 건수와 따로 세요.
// 오른다 쪽을 반올림하고 내린다는 100에서 빼서, 둘을 더하면 늘 100이에요. 표가 없으면 null.
export function votePercent(
  up: number,
  down: number,
): { up: number; down: number } | null {
  const total = up + down;
  if (total <= 0) return null;
  const upPct = Math.round((up * 100) / total);
  return { up: upPct, down: 100 - upPct };
}

// 투표 막대 폭: width 안에 내린다 · 오른다를 비율만큼(사이 2px). 0%인 쪽은 그리지 않아요.
export function voteBar(
  downPct: number,
  width: number,
): { down: number; up: number } {
  if (downPct <= 0) return { down: 0, up: width };
  if (downPct >= 100) return { down: width, up: 0 };
  const room = width - BAR_GAP;
  const down = Math.min(
    room - 1,
    Math.max(1, Math.round((downPct * room) / 100)),
  );
  return { down, up: room - down };
}

// 종목 시트 '과거 신호'의 점(사례 하나에 점 하나). 칸이 좁아 5개까지 그리고 넘으면 '+'를 붙여요.
export const DOT_MAX = 5;

export function signalDots(n: number): { dots: number; more: boolean } {
  return { dots: Math.min(Math.max(n, 0), DOT_MAX), more: n > DOT_MAX };
}

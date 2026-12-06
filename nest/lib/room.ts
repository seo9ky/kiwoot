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

export function signalBar(down: number, none: number, up: number): BarPart[] {
  const parts = (
    [
      ["down", down],
      ["none", none],
      ["up", up],
    ] as const
  ).filter(([, n]) => n > 0);
  const total = parts.reduce((s, [, n]) => s + n, 0);
  if (total === 0) return [];
  const room = BAR_WIDTH - BAR_GAP * (parts.length - 1);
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

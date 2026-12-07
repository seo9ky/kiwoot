// 04 커뮤니티 탭 '키웃키웃' 카드의 스토리 줄 규칙(피그마 04 메모, 12/6).
// 화면 코드와 떼어 둔 순수 함수예요. 시험: lib/stories.test.mjs (npm test)

// 닫힌 둥지는 닫힌 뒤 5일까지만 스토리 줄에 보여요(그 뒤에는 둥지 목록에만).
export const CLOSED_DAYS = 5;

export type StoryTimes = {
  openedAt: string;
  closesAt: string;
  closedAt: string | null;
};

// 둥지가 열려 있는지: 운영자가 닫지 않았고, 닫히는 시각 전이에요. 이 규칙은 여기 하나뿐이에요.
// 서버 코드는 lib/clock.ts의 isOpen으로 불러요(now를 빼면 서비스 시계의 '지금'을 넣어 줘요).
export function isOpenAt(
  closesAt: string,
  closedAt: string | null,
  now: Date,
): boolean {
  return !closedAt && new Date(closesAt).getTime() > now.getTime();
}

// 열린 둥지 전부(새것부터) | 최근 5일 안에 닫힌 둥지(새것부터)
export function splitStories<T extends StoryTimes>(
  nests: T[],
  now: Date,
): { open: T[]; closed: T[] } {
  const newest = (a: T, b: T) =>
    new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime();
  const since = now.getTime() - CLOSED_DAYS * 24 * 60 * 60 * 1000;
  const isOpen = (n: T) => isOpenAt(n.closesAt, n.closedAt, now);
  const open = nests.filter(isOpen).sort(newest);
  const closed = nests
    .filter((n) => !isOpen(n))
    .filter((n) => new Date(n.closedAt ?? n.closesAt).getTime() >= since)
    .sort(newest);
  return { open, closed };
}

// 열린 뒤 지난 시간: "방금", "29분 전", "2시간 전", "1일 전"
export function agoLabel(openedAt: string, now: Date): string {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - new Date(openedAt).getTime()) / 60000),
  );
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

// 열린 둥지의 남은 시간 비율(0~1). 테두리 색이 이만큼 차요.
export function remainingRatio(n: StoryTimes, now: Date): number {
  const start = new Date(n.openedAt).getTime();
  const end = new Date(n.closesAt).getTime();
  if (n.closedAt || end <= start) return 0;
  return Math.min(1, Math.max(0, (end - now.getTime()) / (end - start)));
}

// 말풍선 줄(피그마 04의 말풍선에서 읽은 규칙):
// - 섹터 하나면 한 줄. 둘 이상이면 마지막 섹터만 둘째 줄("반도체 · AI ·" / "소프트웨어").
// - 줄 끝의 섹터 뒤에는 " ·"를 붙여 다음 줄로 이어져요.
// - 한 줄은 말풍선 글자 폭(아이템 86px − 좌우 여백 8×2 = 70px)을 넘지 않아요. 첫 줄이 넘치면
//   첫 섹터만 첫 줄에 두고 나머지를 둘째 줄에 놓아요.
// - 말풍선은 피그마처럼 두 줄까지예요(세 줄이면 스토리 줄이 15px 커져요, 12/6 석이가 정함).
//   그래도 넘치면 둘째 줄에 들어가는 만큼만 두고 나머지는 '외 N'으로 줄여요
//   ("반도체 ·" / "2차전지 외 1"). 섹터 이름은 둥지 화면과 링크의 읽기 글(aria-label)에 다 있어요.
export const BUBBLE_TEXT_MAX = 70;

// 말풍선 폭은 피그마가 재는 법을 그대로 따라요(피그마 04의 일곱 말풍선 폭과 모두 같음, 12/6):
// - 한 줄 폭 = 글자 폭의 합(Noto Sans KR 굵기 500, 1000분의 몇 × 11px) − 0.33px × (글자 수 − 1).
//   피그마는 자간(−3%)을 글자 사이에만 넣어요.
// - 글 상자 폭 = 가장 긴 줄을 올림. 말풍선 폭 = max(52, 글 상자 + 좌우 여백 16).
const BUBBLE_FONT_PX = 11;
const BUBBLE_TRACKING_PX = -0.33;
export const BUBBLE_MIN_WIDTH = 52;
const BUBBLE_PADDING_X = 8;

// 섹터 이름 62개와 '외 N'에 나오는 글자의 폭(글꼴 파일에서 읽은 값). 한글 음절은 모두 920,
// 숫자는 모두 570이에요. 표에 없는 글자는 한 칸(1000)으로 넉넉히 봐서 줄이 넘치지 않게 해요.
const GLYPH_UNITS: Record<string, number> = {
  " ": 225,
  "·": 574,
  ...Object.fromEntries([..."0123456789"].map((d) => [d, 570])),
  A: 622,
  I: 309,
  T: 611,
};
const HANGUL_UNITS = 920;
const UNKNOWN_UNITS = 1000;

export function glyphUnits(ch: string): number | null {
  if (/^[가-힣]$/.test(ch)) return HANGUL_UNITS;
  return GLYPH_UNITS[ch] ?? null;
}

export function lineWidth(line: string): number {
  const chars = [...line];
  if (chars.length === 0) return 0;
  let units = 0;
  for (const ch of chars) units += glyphUnits(ch) ?? UNKNOWN_UNITS;
  return (units * BUBBLE_FONT_PX) / 1000 + BUBBLE_TRACKING_PX * (chars.length - 1);
}

// 피그마의 글 상자 폭(소수 계산 오차는 올리지 않게 1e-6을 빼요)
export function bubbleTextWidth(lines: string[]): number {
  const max = Math.max(0, ...lines.map(lineWidth));
  return max > 0 ? Math.ceil(max - 1e-6) : 0;
}

export function bubbleBoxWidth(lines: string[]): number {
  return Math.max(
    BUBBLE_MIN_WIDTH,
    bubbleTextWidth(lines) + BUBBLE_PADDING_X * 2,
  );
}

const fits = (line: string) => bubbleTextWidth([line]) <= BUBBLE_TEXT_MAX;

export function bubbleLines(names: string[]): string[] {
  if (names.length <= 1) return [...names];
  const last = names[names.length - 1];
  const head = names.slice(0, -1).join(" · ") + " ·";
  if (fits(head)) return [head, last];
  const rest = names.slice(1);
  if (fits(rest.join(" · "))) return [`${names[0]} ·`, rest.join(" · ")];
  // 두 줄에 다 안 들어가요: 둘째 줄에 들어가는 만큼 두고 나머지는 '외 N'
  for (let shown = rest.length - 1; shown >= 1; shown--) {
    const line = `${rest.slice(0, shown).join(" · ")} 외 ${rest.length - shown}`;
    if (fits(line)) return [`${names[0]} ·`, line];
  }
  // 섹터 이름 62개로는 오지 않는 곳이에요(시험이 확인). 그래도 두 줄을 넘지 않게 해요.
  return [`${names[0]} 외 ${rest.length}`];
}

// 원 안 그림: DB의 SVG 글을 <img>용 data 주소로 바꿔요. <img>로 그린 SVG는 스크립트·바깥 주소를
// 쓰지 못해요. 모양이 이상하면(svg로 시작하지 않거나 너무 크면) 그리지 않고 회색 원으로 둬요.
export const THUMBNAIL_MAX = 20000;

export function thumbnailSrc(svg: string | null | undefined): string | null {
  if (!svg) return null;
  const s = svg.trim();
  if (!s.startsWith("<svg") || s.length > THUMBNAIL_MAX) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
}

// 테두리 호: 12시 방향에서 시계 방향으로 ratio만큼(지름 68, 굵기 3의 가운데 반지름 32.5)
export const RING_R = 32.5;

export function ringArc(
  ratio: number,
): { kind: "none" } | { kind: "full" } | { kind: "arc"; d: string } {
  if (!(ratio > 0)) return { kind: "none" };
  if (ratio >= 0.999) return { kind: "full" };
  const t = ratio * 2 * Math.PI;
  const x = 34 + RING_R * Math.sin(t);
  const y = 34 - RING_R * Math.cos(t);
  const large = t > Math.PI ? 1 : 0;
  const f = (v: number) => Number(v.toFixed(3));
  return {
    kind: "arc",
    d: `M 34 ${34 - RING_R} A ${RING_R} ${RING_R} 0 ${large} 1 ${f(x)} ${f(y)}`,
  };
}

// 스토리 테두리의 네 가지 모양(피그마 부품 '상태 × 읽음')
export type StoryRing = "open-unread" | "closed-unread" | "read";

export function storyRing(open: boolean, seen: boolean): StoryRing {
  if (seen) return "read";
  return open ? "open-unread" : "closed-unread";
}

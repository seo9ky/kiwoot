// 04 커뮤니티 탭 '키웃키웃' 카드의 스토리 줄 규칙(피그마 04 메모, 12/6).
// 화면 코드와 떼어 둔 순수 함수예요. 시험: lib/stories.test.mjs (npm test)

// 닫힌 둥지는 닫힌 뒤 5일까지만 스토리 줄에 보여요(그 뒤에는 둥지 목록에만).
export const CLOSED_DAYS = 5;

export type StoryTimes = {
  openedAt: string;
  closesAt: string;
  closedAt: string | null;
};

function openAt(n: StoryTimes, now: Date): boolean {
  return !n.closedAt && new Date(n.closesAt).getTime() > now.getTime();
}

// 열린 둥지 전부(새것부터) | 최근 5일 안에 닫힌 둥지(새것부터)
export function splitStories<T extends StoryTimes>(
  nests: T[],
  now: Date,
): { open: T[]; closed: T[] } {
  const newest = (a: T, b: T) =>
    new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime();
  const since = now.getTime() - CLOSED_DAYS * 24 * 60 * 60 * 1000;
  const open = nests.filter((n) => openAt(n, now)).sort(newest);
  const closed = nests
    .filter((n) => !openAt(n, now))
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

// 말풍선 줄(피그마 04의 다섯 말풍선에서 읽은 규칙):
// - 섹터 하나면 한 줄. 둘 이상이면 마지막 섹터만 둘째 줄("반도체 · AI ·" / "소프트웨어").
// - 줄 끝의 섹터 뒤에는 " ·"를 붙여 다음 줄로 이어져요.
// - 한 줄은 말풍선 글자 폭(아이템 86px − 좌우 여백 8×2 = 70px)을 넘지 않아요. 첫 줄이 넘치면
//   첫 섹터만 첫 줄에 두고 나머지를 둘째 줄에, 그래도 넘치면 섹터마다 한 줄씩 놓아요.
export const BUBBLE_TEXT_MAX = 70;

export function textWidth(s: string): number {
  // 11px Noto Sans KR 기준 어림값(한글 10.2 · 그 밖 6.3 · 빈칸 2.5 · 가운뎃점 3)
  let w = 0;
  for (const ch of s) {
    if (/[ㄱ-ㆎ가-힣]/.test(ch)) w += 10.2;
    else if (ch === " ") w += 2.5;
    else if (ch === "·") w += 3;
    else w += 6.3;
  }
  return w;
}

const fits = (line: string) => textWidth(line) <= BUBBLE_TEXT_MAX;

export function bubbleLines(names: string[]): string[] {
  if (names.length <= 1) return [...names];
  const last = names[names.length - 1];
  const head = names.slice(0, -1).join(" · ") + " ·";
  if (fits(head)) return [head, last];
  const tail = names.slice(1).join(" · ");
  if (fits(tail)) return [`${names[0]} ·`, tail];
  return names.map((n, i) => (i < names.length - 1 ? `${n} ·` : n));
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

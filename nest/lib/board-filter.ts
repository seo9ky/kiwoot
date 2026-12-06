// 08 둥지 목록의 조회 조건(피그마 09 · 10 · 11 · 13) 계산. 서버·브라우저 둘 다 써요. 시험: board-filter.test.mjs

const SEOUL = "Asia/Seoul";

// 둥지가 열린 날(서울 날짜) "2026-12-01"
export function seoulDay(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SEOUL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

// "2026-12-01" → "12월 1일"
export function dayLabel(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${m}월 ${d}일`;
}

export type CalendarDay = { day: string; date: number; inMonth: boolean };

// 달력 한 달: 일요일부터 시작하는 주의 목록. 앞뒤 달의 날짜로 첫 주와 끝 주를 채워요(피그마 11).
export function monthGrid(year: number, month: number): CalendarDay[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offset = first.getUTCDay();
  const rows = Math.ceil((offset + days) / 7);
  const weeks: CalendarDay[][] = [];
  for (let w = 0; w < rows; w++) {
    const week: CalendarDay[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(Date.UTC(year, month - 1, 1 + w * 7 + i - offset));
      week.push({
        day: d.toISOString().slice(0, 10),
        date: d.getUTCDate(),
        inMonth: d.getUTCMonth() === month - 1,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

// 섹터 칩 순서: 숫자 · 영문 · 한글 순(피그마 10과 같아요)
export function sortSectors(names: string[]): string[] {
  return [...new Set(names)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

// 09 '섹터별 조회' 줄의 값: 없으면 null(전체), 하나면 그 이름, 여럿이면 "반도체 외 1개"
export function sectorSummary(selected: string[]): string | null {
  if (selected.length === 0) return null;
  const [first] = sortSectors(selected);
  return selected.length === 1 ? first : `${first} 외 ${selected.length - 1}개`;
}

export type BoardFilter = {
  scrapOnly: boolean; // 알을 눌러 둔 둥지만(13)
  joinedOnly: boolean; // 이 브라우저에서 채팅을 쓰거나 투표한 둥지만
  sectors: string[]; // 고른 섹터 가운데 하나라도 있는 둥지
  day: string | null; // 그날 열린 둥지
};

export const NO_FILTER: BoardFilter = {
  scrapOnly: false,
  joinedOnly: false,
  sectors: [],
  day: null,
};

export function filterCount(f: BoardFilter): number {
  return (
    Number(f.scrapOnly) +
    Number(f.joinedOnly) +
    Number(f.sectors.length > 0) +
    Number(f.day !== null)
  );
}

export function passesFilter(
  nest: { id: number; sectorNames: string[]; day: string },
  f: BoardFilter,
  marks: { scraps: ReadonlySet<number>; joined: ReadonlySet<number> },
): boolean {
  if (f.scrapOnly && !marks.scraps.has(nest.id)) return false;
  if (f.joinedOnly && !marks.joined.has(nest.id)) return false;
  if (
    f.sectors.length > 0 &&
    !f.sectors.some((s) => nest.sectorNames.includes(s))
  )
    return false;
  if (f.day !== null && nest.day !== f.day) return false;
  return true;
}

// 14 닫힌 둥지 전체: 한 페이지에 4개(2칸 × 2줄)
export const PAGE_SIZE = 4;

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

// 페이지 번호 줄(피그마 14 "1 2 3 4 5 … 32"): 지금 쪽 둘레 5개 + 처음 · 끝. 건너뛴 곳은 "…".
export function pageList(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const start = Math.max(1, Math.min(current - 2, total - 4));
  const end = Math.min(total, start + 4);
  const out: (number | "…")[] = [];
  if (start > 1) out.push(1);
  if (start > 2) out.push("…");
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push("…");
  if (end < total) out.push(total);
  return out;
}

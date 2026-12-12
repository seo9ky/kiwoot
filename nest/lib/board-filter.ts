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

// 날짜별 조회 값: 하루면 "12월 1일", 기간이면 "12월 1일 ~ 12월 5일"(12/10 석이 요청)
export function dayRangeLabel(from: string, to: string): string {
  return from === to ? dayLabel(from) : `${dayLabel(from)} ~ ${dayLabel(to)}`;
}

export type DayRange = { from: string; to: string } | null;

// 11 날짜 선택에서 날을 눌렀을 때(12/10 석이 요청: 하루 또는 기간).
// - 고른 게 없으면 그날 하루
// - 하루를 고른 채 다른 날을 누르면 두 날 사이의 기간(앞뒤를 맞춰요), 같은 날을 다시 누르면 풀림
// - 기간을 고른 채 누르면 그날 하루로 새로 시작
export function pickDay(current: DayRange, day: string): DayRange {
  if (current === null) return { from: day, to: day };
  if (current.from === current.to) {
    if (day === current.from) return null;
    return day < current.from
      ? { from: day, to: current.from }
      : { from: current.from, to: day };
  }
  return { from: day, to: day };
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
  likedOnly: boolean; // 하트(좋아요)를 누른 둥지만(13, 12/12 석이 요청. 전에는 스크랩한 둥지만)
  joinedOnly: boolean; // 이 브라우저에서 투표하거나 채팅을 쓰거나 모이를 준 둥지만
  sectors: string[]; // 고른 섹터가 모두 든 둥지(교집합, 12/10 석이 요청. 전에는 하나라도 든 둥지)
  dayFrom: string | null; // 이 날부터(서울 날짜, 그날 포함)
  dayTo: string | null; // 이 날까지(그날 포함). 하루만 고르면 dayFrom과 같아요(12/10 석이 요청)
};

export const NO_FILTER: BoardFilter = {
  likedOnly: false,
  joinedOnly: false,
  sectors: [],
  dayFrom: null,
  dayTo: null,
};

export function filterCount(f: BoardFilter): number {
  return (
    Number(f.likedOnly) +
    Number(f.joinedOnly) +
    Number(f.sectors.length > 0) +
    Number(f.dayFrom !== null)
  );
}

export function passesFilter(
  nest: { id: number; sectorNames: string[]; day: string },
  f: BoardFilter,
  marks: { liked: ReadonlySet<number>; joined: ReadonlySet<number> },
): boolean {
  if (f.likedOnly && !marks.liked.has(nest.id)) return false;
  if (f.joinedOnly && !marks.joined.has(nest.id)) return false;
  if (
    f.sectors.length > 0 &&
    !f.sectors.every((s) => nest.sectorNames.includes(s))
  )
    return false;
  if (f.dayFrom !== null && nest.day < f.dayFrom) return false;
  if (f.dayTo !== null && nest.day > f.dayTo) return false;
  return true;
}

// 08 · 14 검색창: 띄어 쓴 낱말이 모두 맞는 둥지만 남아요.
// - 날짜로 쓴 낱말은 둥지가 열린 날(서울)과 그날로만 맞춰요: "12/6" · "12/06" · "12월 6일" · "12월6일" ·
//   "2026-12-06". "12월"은 그달, "6일"은 그 날짜예요. 날짜를 글자로 찾지 않아 "1/2"가 11/25에 걸리지 않아요.
// - 그 밖의 낱말은 나라 이름 · 섹터 · 제목 같은 글(keys)에 들어 있으면 맞아요. 영문은 대소문자를 가리지 않아요.
export type SearchTerm =
  | { kind: "word"; text: string }
  | { kind: "day"; year: number | null; month: number; date: number }
  | { kind: "month"; month: number }
  | { kind: "date"; date: number };

const okMonth = (m: number) => m >= 1 && m <= 12;
const okDate = (d: number) => d >= 1 && d <= 31;

function searchTerm(token: string): SearchTerm {
  let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(token);
  if (m && okMonth(+m[2]) && okDate(+m[3]))
    return { kind: "day", year: +m[1], month: +m[2], date: +m[3] };
  m = /^(\d{1,2})\/(\d{1,2})$/.exec(token);
  if (m && okMonth(+m[1]) && okDate(+m[2]))
    return { kind: "day", year: null, month: +m[1], date: +m[2] };
  m = /^(\d{1,2})월$/.exec(token);
  if (m && okMonth(+m[1])) return { kind: "month", month: +m[1] };
  m = /^(\d{1,2})일$/.exec(token);
  if (m && okDate(+m[1])) return { kind: "date", date: +m[1] };
  return { kind: "word", text: token };
}

export function parseSearch(query: string): SearchTerm[] {
  const s = query
    .toLowerCase()
    .replace(/(\d+)\s*월\s*(\d+)\s*일/g, "$1/$2") // "12월 6일" · "12월6일" → "12/6"
    .replace(/(\d+)\s*년\s*(\d+)\/(\d+)/g, "$1/$2/$3") // "2026년 12월 6일" → "2026/12/6"
    .replace(/(\d)\s*([-./])\s*(?=\d)/g, "$1$2"); // "12 / 6" → "12/6"
  return s.split(/\s+/).filter(Boolean).map(searchTerm);
}

export function matchesSearch(
  nest: { keys: string; day: string },
  terms: SearchTerm[],
): boolean {
  const [y, m, d] = nest.day.split("-").map(Number);
  const text = nest.keys.toLowerCase();
  return terms.every((t) => {
    if (t.kind === "word") return text.includes(t.text);
    if (t.kind === "month") return m === t.month;
    if (t.kind === "date") return d === t.date;
    return m === t.month && d === t.date && (t.year === null || y === t.year);
  });
}

// 10 섹터 선택의 검색: 이름에 검색어가 든 섹터(영문 대소문자를 가리지 않아요, "ai" → "AI")
export function searchSectors(all: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  return q ? all.filter((s) => s.toLowerCase().includes(q)) : all;
}

// 14 닫힌 둥지 전체: 한 페이지에 4개(2칸 × 2줄)
export const PAGE_SIZE = 4;

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

// 페이지 번호 줄(피그마 14 "1 2 3 4 5 … 32"): 지금 쪽 둘레 span개(기본 5, 좁은 화면 3) + 처음 · 끝.
// 건너뛴 곳은 "…".
export function pageList(
  current: number,
  total: number,
  span = 5,
): (number | "…")[] {
  if (total <= span + 2) return Array.from({ length: total }, (_, i) => i + 1);
  const start = Math.max(
    1,
    Math.min(current - Math.floor(span / 2), total - span + 1),
  );
  const end = Math.min(total, start + span - 1);
  const out: (number | "…")[] = [];
  if (start > 1) out.push(1);
  if (start > 2) out.push("…");
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push("…");
  if (end < total) out.push(total);
  return out;
}

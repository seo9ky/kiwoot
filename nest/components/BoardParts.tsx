"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BoardFilterSheet,
  type SheetPage,
} from "@/components/BoardFilterSheet";
import {
  filterCount,
  matchesSearch,
  NO_FILTER,
  parseSearch,
  passesFilter,
  type BoardFilter,
} from "@/lib/board-filter";
import { readJoined, readScraps, setScrap } from "@/lib/marks";
import { saveScrap } from "@/lib/scrap-db";

// 08 둥지 보관함이 쓰는 것: 검색 · 조회 조건 · 스크랩(표시는 이 브라우저에, 12/10부터 DB에도 남기고 수는 DB가 세요).
export type BoardEntry = {
  id: number;
  open: boolean;
  recent: boolean; // 열린 둥지거나 닫힌 둥지 최근 5개(08 닫힌 줄에 기본으로 나옴)
  keys: string; // 검색할 글: 나라 이름, 섹터, 제목, '열린' · '닫힌'(날짜는 day로 따로 맞춰요)
  sectorNames: string[];
  day: string; // 둥지가 열린 날(서울 날짜 "2026-12-06")
  scraps?: number | null; // DB가 센 스크랩 수(nest_scrap_many). 못 읽으면 null이라 빼요
  card: ReactNode;
};

export function useBoard(entries: BoardEntry[]) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BoardFilter>(NO_FILTER);
  const [sheet, setSheet] = useState<SheetPage | null>(null);
  const [scraps, setScraps] = useState<Set<number>>(new Set());
  const [joined, setJoined] = useState<Set<number>>(new Set());
  // 책갈피를 누른 뒤 DB(set_nest_scrap)가 돌려준 스크랩 수. 없으면 서버가 미리 읽은 수(entry.scraps)를 써요.
  const [scrapCounts, setScrapCounts] = useState<Record<number, number>>({});
  const scrapSeq = useRef<Record<number, number>>({});
  const filterButton = useRef<HTMLButtonElement>(null);

  // 스크랩 · 참여 표시는 이 브라우저에만 있어요(lib/marks.ts).
  useEffect(() => {
    const t = setTimeout(() => {
      setScraps(new Set(readScraps()));
      setJoined(new Set(readJoined()));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // 다른 화면으로 갔다 오면 조회 버튼으로 연 시트는 닫혀 있어요.
  useLayoutEffect(() => () => setSheet(null), []);

  const closeSheet = () => setSheet(null);

  const terms = useMemo(() => parseSearch(query), [query]);
  const shown = entries.filter(
    (e) =>
      // 열린 둥지는 '스크랩한 둥지만'을 켰을 때 스크랩해 둔 것만 보여요(12/9 동동 요청). 그 밖에는 닫힌 둥지만이에요.
      (!e.open || (filter.scrapOnly && scraps.has(e.id))) &&
      matchesSearch(e, terms) &&
      passesFilter(e, filter, { scraps, joined }),
  );
  const active = filterCount(filter);

  return {
    query,
    setQuery,
    terms,
    filter,
    setFilter,
    sheet,
    openSheet: () => setSheet("main"),
    closeSheet,
    filterButton,
    scraps,
    toggleScrap: (id: number) => {
      const on = !scraps.has(id);
      setScraps(new Set(setScrap(scraps, id, on)));
      // DB에도 남겨요. 마지막으로 누른 것의 답만 수에 써요. 못 남기면 수는 그대로예요.
      const seq = (scrapSeq.current[id] ?? 0) + 1;
      scrapSeq.current[id] = seq;
      void saveScrap(id, on).then((res) => {
        if (res.ok && scrapSeq.current[id] === seq)
          setScrapCounts((prev) => ({ ...prev, [id]: res.scraps }));
      });
    },
    scrapCount: (entry: BoardEntry): number | null =>
      scrapCounts[entry.id] ?? entry.scraps ?? null,
    shown,
    active,
    searching: terms.length > 0 || active > 0,
  };
}

export type Board = ReturnType<typeof useBoard>;

// 빈 목록 문구. 스크랩만 켜면 열린 · 닫힌 둥지가 함께 나와서 '닫힌'을 빼요(12/9 동동 요청). 스크랩만(13)일 때도 검색 · 섹터 · 날짜 · 참여 조건이 함께 걸렸는지 따져요.
export function emptyText(
  board: Board,
  kind: "열린" | "닫힌",
  plain: string,
): string {
  const { filter, terms, active } = board;
  const others = terms.length > 0 || active - Number(filter.scrapOnly) > 0;
  if (filter.scrapOnly)
    return others
      ? "조건에 맞는 스크랩한 둥지가 없어요."
      : "스크랩한 둥지가 없어요.";
  return others ? `조건에 맞는 ${kind} 둥지가 없어요.` : plain;
}

// 조회 시트(09 · 10 · 11). board.sheet가 있을 때만 떠요.
export function FilterSheet({
  board,
  entries,
  sectors,
  today,
}: {
  board: Board;
  entries: BoardEntry[];
  sectors: string[];
  today: string;
}) {
  const { sheet, closeSheet, filter, setFilter, filterButton } = board;
  const nestDays = useMemo(() => new Set(entries.map((e) => e.day)), [entries]);
  if (!sheet) return null;
  return (
    <BoardFilterSheet
      value={filter}
      sectors={sectors}
      nestDays={nestDays}
      today={today}
      start={sheet}
      returnFocus={filterButton}
      onApply={(f) => {
        setFilter(f);
        closeSheet();
      }}
      onClose={closeSheet}
    />
  );
}

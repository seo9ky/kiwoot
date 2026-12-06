"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  BoardFilterSheet,
  type SheetPage,
} from "@/components/BoardFilterSheet";
import { Img } from "@/components/community/Img";
import {
  filterCount,
  NO_FILTER,
  passesFilter,
  type BoardFilter,
} from "@/lib/board-filter";
import { readJoined, readScraps, setScrap } from "@/lib/marks";

// 08 둥지 목록과 14 닫힌 둥지 전체가 함께 쓰는 것: 검색 · 조회 조건 · 알(스크랩).
export type BoardEntry = {
  id: number;
  open: boolean;
  recent: boolean; // 열린 둥지거나 닫힌 지 5일 안(08 닫힌 줄에 기본으로 나옴)
  keys: string; // 검색할 글: 나라 이름, 섹터, 제목, 날짜("12/06", "12월 6일")
  sectorNames: string[];
  day: string; // 둥지가 열린 날(서울 날짜 "2026-12-06")
  card: ReactNode;
};

export function useBoard(entries: BoardEntry[], start: SheetPage | null) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BoardFilter>(NO_FILTER);
  const [sheet, setSheet] = useState<SheetPage | null>(start);
  const [scraps, setScraps] = useState<Set<number>>(new Set());
  const [joined, setJoined] = useState<Set<number>>(new Set());

  // 스크랩 · 참여 표시는 이 브라우저에만 있어요(lib/marks.ts).
  useEffect(() => {
    const t = setTimeout(() => {
      setScraps(new Set(readScraps()));
      setJoined(new Set(readJoined()));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter(
    (e) =>
      words.every((w) => e.keys.toLowerCase().includes(w)) &&
      passesFilter(e, filter, { scraps, joined }),
  );
  const active = filterCount(filter);

  return {
    query,
    setQuery,
    words,
    filter,
    setFilter,
    sheet,
    setSheet,
    scraps,
    toggleScrap: (id: number) =>
      setScraps(new Set(setScrap(id, !scraps.has(id)))),
    shown,
    active,
    searching: words.length > 0 || active > 0,
  };
}

export type Board = ReturnType<typeof useBoard>;

// 검색창(12: 검색어가 있으면 지우기) + 조회 버튼(09)
export function SearchRow({ board }: { board: Board }) {
  const { query, setQuery, active, filter, setSheet } = board;
  return (
    <div className="flex items-center gap-[8px] px-[20px] pt-[4px] pb-[8px]">
      <label className="flex h-[44px] min-w-0 flex-1 items-center gap-[8px] rounded-[16px] border border-[#ececf0] bg-white px-[14px]">
        <Img
          src="/figma/08/icon-search.svg"
          width={18}
          height={18}
          className="size-[18px] shrink-0"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="국가, 섹터, 날짜로 둥지 찾기"
          aria-label="둥지 찾기"
          enterKeyHint="search"
          className="min-w-0 flex-1 truncate bg-transparent text-[14px] leading-[20px] tracking-[-0.02em] text-[#222] outline-none placeholder:text-[#bbb]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="검색어 지우기"
            className="size-[18px] shrink-0"
          >
            <Img
              src="/figma/09/icon-clear.svg"
              width={18}
              height={18}
              className="size-[18px]"
            />
          </button>
        )}
      </label>
      <button
        type="button"
        onClick={() => setSheet("main")}
        aria-label={active > 0 ? `조회 조건 ${active}개 적용 중` : "조회 조건"}
        aria-haspopup="dialog"
        className={`flex size-[44px] shrink-0 items-center justify-center rounded-[16px] border bg-white ${active - Number(filter.scrapOnly) > 0 ? "border-[#6a42de]" : "border-[#ececf0]"}`}
      >
        <Img
          src="/figma/08/icon-filter.svg"
          width={20}
          height={20}
          className="size-[20px]"
        />
      </button>
    </div>
  );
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
  const { sheet, setSheet, filter, setFilter } = board;
  const nestDays = useMemo(() => new Set(entries.map((e) => e.day)), [entries]);
  if (!sheet) return null;
  return (
    <BoardFilterSheet
      value={filter}
      sectors={sectors}
      nestDays={nestDays}
      today={today}
      start={sheet}
      onApply={(f) => {
        setFilter(f);
        setSheet(null);
      }}
      onClose={() => setSheet(null)}
    />
  );
}

// 카드 한 장 + 알(스크랩). 알은 피그마 카드의 '스크랩함 · 스크랩 안 함' 그림이고, 카드 아래 줄 오른쪽에 둬요.
export function CardWithScrap({
  entry,
  board,
  bottom,
}: {
  entry: BoardEntry;
  board: Board;
  bottom: number; // 카드 아래에서 알까지(px). 08 카드 17, 14 카드 15
}) {
  const on = board.scraps.has(entry.id);
  return (
    <div className="relative shrink-0 snap-start">
      {entry.card}
      <button
        type="button"
        onClick={() => board.toggleScrap(entry.id)}
        aria-pressed={on}
        aria-label={on ? "알 빼기(스크랩 취소)" : "알 누르기(스크랩)"}
        style={{ bottom }}
        className="absolute right-[16px] size-[24px]"
      >
        <Img
          src={
            on ? "/figma/09/icon-scrap-on.svg" : "/figma/09/icon-scrap-off.svg"
          }
          width={24}
          height={24}
          className="size-[24px]"
        />
      </button>
    </div>
  );
}

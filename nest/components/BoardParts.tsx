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
import { Img } from "@/components/community/Img";
import {
  filterCount,
  matchesSearch,
  NO_FILTER,
  parseSearch,
  passesFilter,
  type BoardFilter,
} from "@/lib/board-filter";
import { readJoined, readScraps, setScrap } from "@/lib/marks";

// 08 둥지 목록과 14 닫힌 둥지 전체가 함께 쓰는 것: 검색 · 조회 조건 · 알(스크랩).
export type BoardEntry = {
  id: number;
  open: boolean;
  recent: boolean; // 열린 둥지거나 닫힌 둥지 최근 5개(08 닫힌 줄에 기본으로 나옴)
  keys: string; // 검색할 글: 나라 이름, '시연용', 섹터, 제목, '열린' · '닫힌'(날짜는 day로 따로 맞춰요)
  sectorNames: string[];
  day: string; // 둥지가 열린 날(서울 날짜 "2026-12-06")
  card: ReactNode;
};

// urlSheet: 주소의 ?find=로 바로 연 시트(14. 08 '전체 보기' 카드의 섹터로 찾기 · 날짜로 찾기).
// 닫으면 주소에서 ?find=를 빼요. 그래야 08로 갔다가 다시 눌러도(이 화면이 숨었다 다시 보여도) 또 열려요.
export function useBoard(
  entries: BoardEntry[],
  urlSheet: SheetPage | null = null,
) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BoardFilter>(NO_FILTER);
  const [ownSheet, setOwnSheet] = useState<SheetPage | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [scraps, setScraps] = useState<Set<number>>(new Set());
  const [joined, setJoined] = useState<Set<number>>(new Set());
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
  useLayoutEffect(() => () => setOwnSheet(null), []);

  // 주소에서 ?find=가 빠지면 '닫음' 표시를 지워, 다음에 ?find=로 오면 다시 열려요.
  if (!urlSheet && dismissed) setDismissed(false);
  const sheet = (dismissed ? null : urlSheet) ?? ownSheet;
  const closeSheet = () => {
    setOwnSheet(null);
    if (urlSheet) {
      setDismissed(true);
      // 서버에 다시 묻지 않고 주소만 바꿔요(뒤로 가기 기록도 늘지 않아요).
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const terms = useMemo(() => parseSearch(query), [query]);
  const shown = entries.filter(
    (e) =>
      matchesSearch(e, terms) && passesFilter(e, filter, { scraps, joined }),
  );
  const active = filterCount(filter);

  return {
    query,
    setQuery,
    terms,
    filter,
    setFilter,
    sheet,
    openSheet: () => setOwnSheet("main"),
    closeSheet,
    filterButton,
    scraps,
    toggleScrap: (id: number) =>
      setScraps(new Set(setScrap(scraps, id, !scraps.has(id)))),
    shown,
    active,
    searching: terms.length > 0 || active > 0,
  };
}

export type Board = ReturnType<typeof useBoard>;

// 빈 목록 문구. 스크랩만(13)일 때도 검색 · 섹터 · 날짜 · 참여 조건이 함께 걸렸는지 따져요.
export function emptyText(
  board: Board,
  kind: "열린" | "닫힌",
  plain: string,
): string {
  const { filter, terms, active } = board;
  const others = terms.length > 0 || active - Number(filter.scrapOnly) > 0;
  if (filter.scrapOnly)
    return others
      ? `조건에 맞는 스크랩한 ${kind} 둥지가 없어요.`
      : `알을 눌러 둔 ${kind} 둥지가 없어요.`;
  return others ? `조건에 맞는 ${kind} 둥지가 없어요.` : plain;
}

// 검색창(12: 검색어가 있으면 지우기) + 조회 버튼(09)
export function SearchRow({ board }: { board: Board }) {
  const { query, setQuery, active, filter, openSheet, filterButton } = board;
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
        ref={filterButton}
        type="button"
        onClick={openSheet}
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
    <div className="relative min-w-0 shrink-0 snap-start">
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

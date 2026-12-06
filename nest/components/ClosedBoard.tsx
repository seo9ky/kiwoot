"use client";

import Link from "next/link";
import { useState } from "react";
import type { SheetPage } from "@/components/BoardFilterSheet";
import {
  CardWithScrap,
  FilterSheet,
  SearchRow,
  useBoard,
  type Board,
  type BoardEntry,
} from "@/components/BoardParts";
import { Img } from "@/components/community/Img";
import { pageCount, pageList, PAGE_SIZE } from "@/lib/board-filter";

// 14 닫힌 둥지 전체(피그마 14). 08과 같은 검색 · 조회, 두 칸 × 두 줄 카드(한 페이지 4개),
// 아래에 이전 · 페이지 번호 · 다음. 최근에 닫힌 순서예요.
export function ClosedBoard({
  entries,
  sectors,
  today,
  start,
}: {
  entries: BoardEntry[];
  sectors: string[];
  today: string;
  start: SheetPage | null; // 08 카드의 '섹터로 찾기 · 날짜로 찾기'로 오면 그 시트부터
}) {
  const board = useBoard(entries, start);
  const [page, setPage] = useState(1);
  const { shown } = board;
  const pages = pageCount(shown.length);
  const current = Math.min(page, pages);
  const slice = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <>
      <header className="relative flex h-[38px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
        <Link href="/nests" aria-label="둥지 목록으로" className="size-[30px]">
          <Img src="/figma/04/icon-back.svg" className="size-[30px]" />
        </Link>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] leading-[24px] font-medium tracking-[-0.02em] whitespace-nowrap text-[#222]">
          닫힌 둥지 전체
        </h1>
        <span aria-hidden className="size-[24px]" />
      </header>
      <SearchRow board={withPageReset(board, () => setPage(1))} />

      <div className="flex flex-col gap-[12px] px-[20px] pt-[2px] pb-[12px]">
        <p className="text-[14px] leading-[18px] tracking-[-0.02em] whitespace-nowrap text-[#666]">
          {board.searching ? "조건에 맞는 닫힌 둥지" : "닫힌 둥지"}{" "}
          {shown.length.toLocaleString("ko-KR")}개 · 최근에 닫힌 순서
        </p>
        {slice.length === 0 ? (
          <p className="py-[16px] text-[14px] text-[#999]">
            {board.filter.scrapOnly
              ? "알을 눌러 둔 닫힌 둥지가 없어요."
              : board.searching
                ? "조건에 맞는 닫힌 둥지가 없어요."
                : "닫힌 둥지가 없어요."}
          </p>
        ) : (
          <div className="grid grid-cols-[192px_192px] justify-between gap-y-[16px]">
            {slice.map((e) => (
              <CardWithScrap key={e.id} entry={e} board={board} bottom={15} />
            ))}
          </div>
        )}
        {pages > 1 && (
          <Pager
            current={current}
            pages={pages}
            onPage={(p) => {
              setPage(p);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
      </div>

      <FilterSheet
        board={withPageReset(board, () => setPage(1))}
        entries={entries}
        sectors={sectors}
        today={today}
      />
    </>
  );
}

// 검색어나 조회 조건이 바뀌면 1쪽으로 돌아가요.
function withPageReset(board: Board, reset: () => void): Board {
  return {
    ...board,
    setQuery: (q) => {
      reset();
      board.setQuery(q);
    },
    setFilter: (f) => {
      reset();
      board.setFilter(f);
    },
  };
}

function Pager({
  current,
  pages,
  onPage,
}: {
  current: number;
  pages: number;
  onPage: (p: number) => void;
}) {
  const first = current === 1;
  const last = current === pages;
  return (
    <nav
      aria-label="페이지"
      className="mt-[1px] flex h-[44px] items-center justify-center gap-[6px]"
    >
      <button
        type="button"
        onClick={() => !first && onPage(current - 1)}
        disabled={first}
        aria-label="이전 페이지"
        className={`size-[40px] ${first ? "cursor-default" : ""}`}
      >
        {/* 피그마의 '이전 페이지'는 1쪽이라 흐린 그림이에요. 넘길 수 있으면 '다음' 그림을 뒤집어 써요. */}
        <Img
          src={
            first
              ? "/figma/14/icon-page-prev.svg"
              : "/figma/14/icon-page-next.svg"
          }
          width={40}
          height={40}
          className={`size-[40px] ${first ? "" : "rotate-180"}`}
        />
      </button>
      <div className="flex items-center gap-[2px]">
        {pageList(current, pages).map((p, i) =>
          p === "…" ? (
            <span
              key={`gap-${i}`}
              className="flex h-[34px] w-[20px] items-center justify-center text-[14px] leading-[1.2] font-medium text-[#bbb]"
            >
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p)}
              aria-current={p === current ? "page" : undefined}
              aria-label={`${p}쪽`}
              className={`flex size-[34px] items-center justify-center rounded-[17px] text-[14px] leading-[1.2] ${p === current ? "bg-[#001e5a] font-bold text-white" : "font-medium text-[#666]"}`}
            >
              {p}
            </button>
          ),
        )}
      </div>
      <button
        type="button"
        onClick={() => !last && onPage(current + 1)}
        disabled={last}
        aria-label="다음 페이지"
        className={`size-[40px] ${last ? "cursor-default" : ""}`}
      >
        <Img
          src={
            last
              ? "/figma/14/icon-page-prev.svg"
              : "/figma/14/icon-page-next.svg"
          }
          width={40}
          height={40}
          className={`size-[40px] ${last ? "rotate-180" : ""}`}
        />
      </button>
    </nav>
  );
}

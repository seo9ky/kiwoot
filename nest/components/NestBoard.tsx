"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  CardWithScrap,
  FilterSheet,
  SearchRow,
  useBoard,
  type Board,
  type BoardEntry,
} from "@/components/BoardParts";
import { Img } from "@/components/community/Img";

export type { BoardEntry } from "@/components/BoardParts";

// 08 둥지 목록 · 09~13 조회 조건: 검색, 조회 시트, 열린 둥지 · 닫힌 둥지 두 줄.
// 카드는 서버에서 그려 받고, 여기서는 거르기만 해요.
// 닫힌 줄은 닫힌 지 5일 안의 둥지와 맨 끝 '전체 보기' 카드(14로)예요.
// 검색하거나 조회 조건을 걸면 오래된 닫힌 둥지까지 모두 찾아요.
export function NestBoard({
  entries,
  sectors,
  today,
  allCard,
}: {
  entries: BoardEntry[];
  sectors: string[];
  today: string;
  allCard: ReactNode;
}) {
  const board = useBoard(entries, null);
  const { shown, words, filter, setFilter, searching, query } = board;
  const open = shown.filter((e) => e.open);
  const closed = shown.filter((e) => !e.open && (searching || e.recent));

  const emptyOpen = filter.scrapOnly
    ? "알을 눌러 둔 열린 둥지가 없어요."
    : searching
      ? "조건에 맞는 열린 둥지가 없어요."
      : "지금 열린 둥지가 없어요.";
  const emptyClosed = filter.scrapOnly
    ? "알을 눌러 둔 닫힌 둥지가 없어요."
    : searching
      ? "조건에 맞는 닫힌 둥지가 없어요."
      : "최근 5일 안에 닫힌 둥지가 없어요.";

  return (
    <>
      <BoardHeader
        scrapView={filter.scrapOnly}
        onLeaveScrap={() => setFilter({ ...filter, scrapOnly: false })}
      />
      <SearchRow board={board} />

      {words.length > 0 && (
        <p className="px-[20px] pb-[4px] text-[13px] leading-[18px] text-[#666]">
          &quot;{query.trim()}&quot; 검색 결과 {open.length + closed.length}개
        </p>
      )}

      <Row title="열린 둥지" entries={open} empty={emptyOpen} board={board} />
      <Row
        title="닫힌 둥지"
        entries={closed}
        empty={emptyClosed}
        board={board}
        tail={searching ? null : allCard}
        gapTop
      />

      <FilterSheet
        board={board}
        entries={entries}
        sectors={sectors}
        today={today}
      />
    </>
  );
}

// 머리: 08은 '둥지 목록'과 더보기, 13(스크랩한 둥지만)은 '스크랩한 둥지'와 알.
// 13의 알을 누르면 스크랩 조건을 끄고 목록으로 돌아가요.
export function BoardHeader({
  scrapView = false,
  onLeaveScrap,
}: {
  scrapView?: boolean;
  onLeaveScrap?: () => void;
}) {
  return (
    <header className="relative flex h-[38px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
      <Link href="/" aria-label="커뮤니티 탭으로" className="size-[30px]">
        <Img src="/figma/04/icon-back.svg" className="size-[30px]" />
      </Link>
      <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] leading-[24px] font-medium tracking-[-0.02em] whitespace-nowrap text-[#222]">
        {scrapView ? "스크랩한 둥지" : "둥지 목록"}
      </h1>
      {scrapView ? (
        <button
          type="button"
          onClick={onLeaveScrap}
          aria-label="둥지 목록으로"
          className="-mr-[3px] size-[24px]"
        >
          <Img
            src="/figma/09/icon-scrap-on.svg"
            width={24}
            height={24}
            className="size-[24px]"
          />
        </button>
      ) : (
        <span
          aria-hidden
          className="flex h-[30px] w-[15px] flex-col items-center justify-center gap-[5px]"
        >
          <i className="size-[4px] rounded-full bg-[#333]" />
          <i className="size-[4px] rounded-full bg-[#333]" />
          <i className="size-[4px] rounded-full bg-[#333]" />
        </span>
      )}
    </header>
  );
}

function Row({
  title,
  entries,
  empty,
  board,
  tail = null,
  gapTop = false,
}: {
  title: string;
  entries: BoardEntry[];
  empty: string;
  board: Board;
  tail?: ReactNode;
  gapTop?: boolean;
}) {
  return (
    <section aria-label={title} className={gapTop ? "pt-[14px]" : ""}>
      <h2 className="flex h-[28px] items-center px-[20px] text-[20px] leading-[28px] font-bold tracking-[-0.02em] text-[#222]">
        {title}
      </h2>
      {entries.length === 0 && !tail ? (
        <p className="px-[20px] py-[16px] text-[14px] text-[#999]">{empty}</p>
      ) : (
        <div className="flex snap-x snap-mandatory scroll-px-[20px] gap-[12px] overflow-x-auto px-[20px] pt-[10px] pb-[6px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {entries.map((e) => (
            <CardWithScrap key={e.id} entry={e} board={board} bottom={17} />
          ))}
          {tail}
        </div>
      )}
    </section>
  );
}

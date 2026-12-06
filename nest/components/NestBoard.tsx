"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BoardFilterSheet } from "@/components/BoardFilterSheet";
import { Img } from "@/components/community/Img";
import {
  filterCount,
  NO_FILTER,
  passesFilter,
  type BoardFilter,
} from "@/lib/board-filter";
import { readJoined, readScraps, setScrap } from "@/lib/marks";

// 08 둥지 목록 · 09~13 조회 조건: 검색(국가 · 섹터 · 날짜 · 제목 글자), 조회 시트,
// 열린 둥지 · 닫힌 둥지 두 줄. 카드는 서버에서 그려 받고, 여기서는 거르기만 해요.
export type BoardEntry = {
  id: number;
  open: boolean;
  keys: string; // 검색할 글: 나라 이름, 섹터, 제목, 날짜("12/06", "12월 6일")
  sectorNames: string[];
  day: string; // 둥지가 열린 날(서울 날짜 "2026-12-06")
  card: ReactNode;
};

export function NestBoard({
  entries,
  sectors,
  today,
}: {
  entries: BoardEntry[];
  sectors: string[];
  today: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BoardFilter>(NO_FILTER);
  const [sheet, setSheet] = useState(false);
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

  const nestDays = useMemo(() => new Set(entries.map((e) => e.day)), [entries]);

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter(
    (e) =>
      words.every((w) => e.keys.toLowerCase().includes(w)) &&
      passesFilter(e, filter, { scraps, joined }),
  );
  const open = shown.filter((e) => e.open);
  const closed = shown.filter((e) => !e.open);
  const active = filterCount(filter);

  function toggleScrap(id: number) {
    setScraps(new Set(setScrap(id, !scraps.has(id))));
  }

  const emptyOpen = filter.scrapOnly
    ? "알을 눌러 둔 열린 둥지가 없어요."
    : active > 0 || words.length > 0
      ? "조건에 맞는 열린 둥지가 없어요."
      : "지금 열린 둥지가 없어요.";
  const emptyClosed = filter.scrapOnly
    ? "알을 눌러 둔 닫힌 둥지가 없어요."
    : active > 0 || words.length > 0
      ? "조건에 맞는 닫힌 둥지가 없어요."
      : "닫힌 둥지가 없어요.";

  return (
    <>
      <BoardHeader
        scrapView={filter.scrapOnly}
        onLeaveScrap={() => setFilter({ ...filter, scrapOnly: false })}
      />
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
          onClick={() => setSheet(true)}
          aria-label={
            active > 0 ? `조회 조건 ${active}개 적용 중` : "조회 조건"
          }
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

      {words.length > 0 && (
        <p className="px-[20px] pb-[4px] text-[13px] leading-[18px] text-[#666]">
          &quot;{query.trim()}&quot; 검색 결과 {shown.length}개
        </p>
      )}

      <Row
        title="열린 둥지"
        entries={open}
        empty={emptyOpen}
        scraps={scraps}
        onScrap={toggleScrap}
      />
      <Row
        title="닫힌 둥지"
        entries={closed}
        empty={emptyClosed}
        scraps={scraps}
        onScrap={toggleScrap}
        gapTop
      />

      {sheet && (
        <BoardFilterSheet
          value={filter}
          sectors={sectors}
          nestDays={nestDays}
          today={today}
          onApply={(f) => {
            setFilter(f);
            setSheet(false);
          }}
          onClose={() => setSheet(false)}
        />
      )}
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
  scraps,
  onScrap,
  gapTop = false,
}: {
  title: string;
  entries: BoardEntry[];
  empty: string;
  scraps: ReadonlySet<number>;
  onScrap: (id: number) => void;
  gapTop?: boolean;
}) {
  return (
    <section aria-label={title} className={gapTop ? "pt-[14px]" : ""}>
      <h2 className="flex h-[28px] items-center px-[20px] text-[20px] leading-[28px] font-bold tracking-[-0.02em] text-[#222]">
        {title}
      </h2>
      {entries.length === 0 ? (
        <p className="px-[20px] py-[16px] text-[14px] text-[#999]">{empty}</p>
      ) : (
        <div className="flex snap-x snap-mandatory scroll-px-[20px] gap-[12px] overflow-x-auto px-[20px] pt-[10px] pb-[6px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {entries.map((e) => {
            const on = scraps.has(e.id);
            return (
              <div key={e.id} className="relative shrink-0 snap-start">
                {e.card}
                {/* 알(스크랩): 피그마 카드의 '스크랩함 · 스크랩 안 함' 그림. 카드 아래 줄 오른쪽에 둬요. */}
                <button
                  type="button"
                  onClick={() => onScrap(e.id)}
                  aria-pressed={on}
                  aria-label={on ? "알 빼기(스크랩 취소)" : "알 누르기(스크랩)"}
                  className="absolute right-[16px] bottom-[17px] size-[24px]"
                >
                  <Img
                    src={
                      on
                        ? "/figma/09/icon-scrap-on.svg"
                        : "/figma/09/icon-scrap-off.svg"
                    }
                    width={24}
                    height={24}
                    className="size-[24px]"
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

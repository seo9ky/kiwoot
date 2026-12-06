"use client";

import { useState, type ReactNode } from "react";
import { Img } from "@/components/community/Img";

// 08 둥지 목록: 검색(국가 · 섹터 · 날짜 · 제목 글자)과 열린 둥지 · 닫힌 둥지 두 줄.
// 카드는 서버에서 그려 받고, 여기서는 검색어로 거르기만 해요.
export type BoardEntry = {
  id: number;
  open: boolean;
  keys: string; // 검색할 글: 나라 이름, 섹터, 제목, 날짜("12/06", "12월 6일")
  card: ReactNode;
};

export function NestBoard({ entries }: { entries: BoardEntry[] }) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((e) =>
    words.every((w) => e.keys.toLowerCase().includes(w)),
  );
  const open = shown.filter((e) => e.open);
  const closed = shown.filter((e) => !e.open);

  return (
    <>
      <div className="flex items-center gap-[8px] px-[20px] pt-[4px] pb-[8px]">
        <label className="flex h-[44px] min-w-0 flex-1 items-center gap-[8px] rounded-[16px] border border-[#ececf0] bg-white px-[14px]">
          <Img
            src="/figma/08/icon-search.svg"
            width={18}
            height={18}
            className="size-[18px] shrink-0"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="국가, 섹터, 날짜로 둥지 찾기"
            aria-label="둥지 찾기"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[14px] leading-[20px] tracking-[-0.02em] text-[#222] outline-none placeholder:text-[#bbb]"
          />
        </label>
        {/* 조회 조건(09~13)은 아직 만들지 않았어요. 모양만 두고 누를 곳은 없어요. */}
        <span
          aria-hidden
          className="flex size-[44px] shrink-0 items-center justify-center rounded-[16px] border border-[#ececf0] bg-white"
        >
          <Img
            src="/figma/08/icon-filter.svg"
            width={20}
            height={20}
            className="size-[20px]"
          />
        </span>
      </div>

      {words.length > 0 && (
        <p className="px-[20px] pb-[4px] text-[13px] leading-[18px] text-[#666]">
          &quot;{query.trim()}&quot; 검색 결과 {shown.length}개
        </p>
      )}

      <Row title="열린 둥지" entries={open} empty="지금 열린 둥지가 없어요." />
      <Row
        title="닫힌 둥지"
        entries={closed}
        empty="닫힌 둥지가 없어요."
        gapTop
      />
    </>
  );
}

function Row({
  title,
  entries,
  empty,
  gapTop = false,
}: {
  title: string;
  entries: BoardEntry[];
  empty: string;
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
          {entries.map((e) => (
            <div key={e.id} className="shrink-0">
              {e.card}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  emptyText,
  FilterSheet,
  useBoard,
  type Board,
  type BoardEntry,
} from "@/components/BoardParts";
import { Img } from "@/components/community/Img";
import { pageCount, pageList, PAGE_SIZE } from "@/lib/board-filter";
import { dragOffset, swipeTarget, WHEEL_MIN } from "@/lib/swipe-page";

// 08 둥지 보관함(12/8 석이 요청, 설문 시안 '둥지 보관함'). 04 키웃키웃 카드 머리의 '둥지 전체' 아이콘에서 와요.
// - 머리: 뒤로 · 키웃키웃 로고 · 더보기(모양만). 그 아래 왼쪽에 큰 제목, 오른쪽에 검색 · 필터 아이콘(05 리포트와 같은 모양).
// - 닫힌 둥지만 두 칸 × 두 줄(한 페이지 4개), 아래 이전 · 페이지 번호 · 다음. 최근에 닫힌 순서예요.
//   카드 묶음을 좌우로 끌거나(손가락 · 마우스) 트랙패드로 옆으로 밀어도 넘어가요(12/8 석이 요청, SwipePages).
// - 검색 아이콘을 누르면 제목 옆에 검색창이 펼쳐져요. 필터 아이콘은 09 조회 시트(스크랩 · 참여 · 섹터 · 날짜).
// - 카드 오른쪽 아래 책갈피는 스크랩이에요(이 브라우저에만, lib/marks.ts). 수는 세지 않아요.
export function NestBox({
  entries,
  sectors,
  today,
}: {
  entries: BoardEntry[];
  sectors: string[];
  today: string;
}) {
  const raw = useBoard(entries);
  const [page, setPage] = useState(1);
  const board = withPageReset(raw, () => setPage(1));
  const { shown, terms, query, filter } = board;
  const pages = pageCount(shown.length);
  const current = Math.min(page, pages);
  const slice = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <>
      <BoxHeader />
      <TitleRow
        board={board}
        title={filter.scrapOnly ? "스크랩한 둥지" : "둥지 보관함"}
      />

      {terms.length > 0 && (
        <p className="px-[21px] pt-[4px] text-[12px] leading-[16px] font-medium text-[#999]">
          &quot;{query.trim()}&quot; 검색 결과 {shown.length}개
        </p>
      )}

      <div className="flex flex-col gap-[8px] px-[16px] pt-[10px] pb-[12px]">
        {slice.length === 0 ? (
          <p className="px-[4px] py-[16px] text-[14px] text-[#999]">
            {emptyText(board, "닫힌", "아직 닫힌 둥지가 없어요.")}
          </p>
        ) : (
          <SwipePages
            current={current}
            pages={pages}
            onPage={(p) => setPage(p)}
          >
            <div className="grid grid-cols-2 gap-[10px]">
              {slice.map((e) => (
                <BoxCard key={e.id} entry={e} board={board} />
              ))}
            </div>
          </SwipePages>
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
        board={board}
        entries={entries}
        sectors={sectors}
        today={today}
      />
    </>
  );
}

// 05 · 07과 같은 머리: 뒤로 · 키웃키웃 로고(누르면 04로) · 더보기(모양만)
export function BoxHeader() {
  return (
    <header className="relative flex h-[44px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
      <Link
        href="/community"
        aria-label="커뮤니티 탭으로"
        className="size-[30px]"
      >
        <Img src="/figma/04/icon-back.svg" className="size-[30px]" />
      </Link>
      <Link
        href="/community"
        aria-label="키웃키웃 홈으로"
        className="absolute top-[12px] left-1/2 h-[20px] w-[80px] -translate-x-1/2 after:absolute after:-inset-[12px] after:content-['']"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/04/kiwoot-logo.svg"
          alt=""
          className="block h-[20px] w-[80px]"
        />
      </Link>
      <span
        aria-hidden
        className="flex h-[30px] w-[15px] flex-col items-center justify-center gap-[5px]"
      >
        <i className="size-[4px] rounded-full bg-[#333]" />
        <i className="size-[4px] rounded-full bg-[#333]" />
        <i className="size-[4px] rounded-full bg-[#333]" />
      </span>
    </header>
  );
}

const SEARCH_ICON = (
  <svg aria-hidden viewBox="0 0 14 14" fill="none" className="size-[17px]">
    <path
      d="M10.5 6.2a4.3 4.3 0 1 1-8.6 0 4.3 4.3 0 0 1 8.6 0Z"
      stroke="#555"
      strokeWidth="1.6"
    />
    <path
      d="m9.4 9.4 2.9 2.9"
      stroke="#555"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

// 큰 제목 + 검색 · 필터 아이콘(흰 원 34px). 검색 중이면 제목 옆에 검색창이 펼쳐져요.
function TitleRow({ board, title }: { board: Board; title: string }) {
  const { query, setQuery, active, filter, openSheet, filterButton } = board;
  const [searching, setSearching] = useState(false);
  const showField = searching || query.length > 0;
  const filtered = active - Number(filter.scrapOnly) > 0;
  return (
    <div className="flex h-[50px] items-center gap-[8px] px-[20px] pt-[4px]">
      <h1 className="shrink-0 text-[26px] leading-[32px] font-bold tracking-[-0.03em] whitespace-nowrap text-[#222] max-[380px]:text-[22px]">
        {title}
      </h1>
      {showField ? (
        <label className="ml-[6px] flex h-[38px] min-w-0 flex-1 items-center gap-[8px] rounded-[19px] bg-white pr-[12px] pl-[14px] ring-[1.5px] ring-[#6a42de]">
          {SEARCH_ICON}
          <input
            type="text"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
            onBlur={() => {
              if (!query.trim()) setSearching(false);
            }}
            placeholder="국가, 섹터, 날짜"
            aria-label="둥지 찾기"
            enterKeyHint="search"
            className="min-w-0 flex-1 truncate bg-transparent text-[15px] leading-[20px] font-medium text-[#222] outline-none placeholder:font-normal placeholder:text-[#bbb]"
          />
          {query && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                setSearching(false);
              }}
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
      ) : (
        <>
          <span aria-hidden className="flex-1" />
          <button
            type="button"
            onClick={() => setSearching(true)}
            aria-label="둥지 찾기"
            className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-[#ece9f7] active:bg-[#f4f1ff]"
          >
            {SEARCH_ICON}
          </button>
        </>
      )}
      <button
        ref={filterButton}
        type="button"
        onClick={openSheet}
        aria-label={active > 0 ? `조회 조건 ${active}개 적용 중` : "조회 조건"}
        aria-haspopup="dialog"
        className={`flex size-[34px] shrink-0 items-center justify-center rounded-full bg-white active:bg-[#f4f1ff] ${filtered ? "ring-[1.5px] ring-[#6a42de]" : "ring-1 ring-[#ece9f7]"}`}
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          fill="none"
          stroke="#555"
          strokeWidth="1.8"
          strokeLinecap="round"
          className="size-[17px]"
        >
          <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
        </svg>
      </button>
    </div>
  );
}

// 카드 + 오른쪽 아래 책갈피(스크랩). 책갈피는 카드 링크 밖의 버튼이에요.
function BoxCard({ entry, board }: { entry: BoardEntry; board: Board }) {
  const on = board.scraps.has(entry.id);
  return (
    <div className="relative min-w-0">
      {entry.card}
      <button
        type="button"
        onClick={() => board.toggleScrap(entry.id)}
        aria-pressed={on}
        aria-label={on ? "스크랩 취소" : "스크랩"}
        className="absolute right-[9px] bottom-[8px] flex size-[26px] items-center justify-center"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]">
          <path
            d="M6.5 3.8h11a.9.9 0 0 1 .9.9v15.2a.4.4 0 0 1-.65.3L12 15.9l-5.75 4.3a.4.4 0 0 1-.65-.3V4.7a.9.9 0 0 1 .9-.9Z"
            fill={on ? "#6a42de" : "none"}
            stroke={on ? "#6a42de" : "#999"}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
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

// 이전 · 페이지 번호 · 다음(옛 14 닫힌 둥지 전체에서 옮겨 옴, 피그마 14 그림).
// 좁은 화면(426px 아래)에서는 페이지 번호를 지금 쪽 둘레 3개로 줄여 한 줄에 들어가게 해요.
const NARROW = "(max-width: 425px)";

function useNarrow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(NARROW);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

// 카드 묶음을 좌우로 넘겨요. 세로 스크롤은 브라우저에 맡기고(touch-action: pan-y), 옆으로 8px 넘게
// 움직인 뒤에야 끌기로 봐요. 그래서 카드 · 책갈피를 그냥 누르는 것은 그대로 돼요. 끈 뒤에 오는 누름은 막아요.
function SwipePages({
  current,
  pages,
  onPage,
  children,
}: {
  current: number;
  pages: number;
  onPage: (p: number) => void;
  children: ReactNode;
}) {
  const start = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  const swallowClick = useRef(false);
  const wheel = useRef({ sum: 0, lockUntil: 0 });
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);

  const end = (e: React.PointerEvent<HTMLDivElement>, cancel: boolean) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    if (s.dragging) {
      setDragging(false);
      setDx(0);
      if (!cancel) {
        const to = swipeTarget(e.clientX - s.x, e.clientY - s.y, current, pages);
        if (to !== null) onPage(to);
      }
    }
  };

  return (
    <div
      className="touch-pan-y select-none"
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        swallowClick.current = false;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return;
        const mx = e.clientX - s.x;
        const my = e.clientY - s.y;
        if (!s.dragging) {
          if (Math.abs(mx) < 8 || Math.abs(mx) < Math.abs(my)) {
            if (Math.abs(my) > 8) start.current = null; // 세로로 움직이면 스크롤이에요
            return;
          }
          s.dragging = true;
          swallowClick.current = true;
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        setDx(dragOffset(mx, current, pages));
      }}
      onPointerUp={(e) => end(e, false)}
      onPointerCancel={(e) => end(e, true)}
      onClickCapture={(e) => {
        if (swallowClick.current) {
          swallowClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDragStart={(e) => e.preventDefault()}
      onWheel={(e) => {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        const w = wheel.current;
        const now = Date.now();
        if (now < w.lockUntil) return;
        w.sum += e.deltaX;
        if (Math.abs(w.sum) < WHEEL_MIN) return;
        const to = w.sum > 0 ? current + 1 : current - 1;
        w.sum = 0;
        w.lockUntil = now + 600; // 한 번 밀기에 한 쪽만
        if (to >= 1 && to <= pages) onPage(to);
      }}
      style={{
        transform: dx ? `translateX(${dx}px)` : undefined,
        transition: dragging ? "none" : "transform 200ms ease-out",
      }}
    >
      {children}
    </div>
  );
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
  const narrow = useNarrow();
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
        {pageList(current, pages, narrow ? 3 : 5).map((p, i) =>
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

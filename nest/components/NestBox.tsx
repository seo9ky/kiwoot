"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  emptyText,
  FilterSheet,
  useBoard,
  type Board,
  type BoardEntry,
} from "@/components/BoardParts";
import { Img } from "@/components/community/Img";
import { BellButton } from "@/components/community/HostControls";
import { KiwootMenu } from "@/components/KiwootMenu";
import {
  dayRangeLabel,
  NO_FILTER,
  pageCount,
  pageList,
  PAGE_SIZE,
  sectorSummary,
} from "@/lib/board-filter";
import { dragOffset, releaseTarget, WHEEL_MIN } from "@/lib/swipe-page";

// 08 둥지 보관함(12/8 석이 요청, 설문 시안 '둥지 보관함'). 04 키웃키웃 카드 머리의 '둥지 전체' 아이콘에서 와요.
// - 머리: 뒤로 · 키웃키웃 로고 · 둥지 알림 종 · 키웃키웃 메뉴. 그 아래 왼쪽에 큰 제목, 오른쪽에 검색 · 필터 아이콘(05 리포트와 같은 모양).
// - 닫힌 둥지만 두 칸 × 두 줄(한 페이지 4개), 아래 이전 · 페이지 번호 · 다음. 최근에 닫힌 순서예요.
//   카드 묶음을 좌우로 끌거나(손가락 · 마우스) 트랙패드로 옆으로 밀어도 넘어가요(12/8 석이 요청, SwipePages).
//   앞뒤 쪽이 옆에 붙어 있어 끄는 동안 이어 보이고, 놓으면 미끄러져 넘어가요(12/9 석이 요청).
// - 검색 아이콘을 누르면 제목 옆에 검색창이 펼쳐져요. 필터 아이콘은 아래로 작은 목록을 열어요(12/10): 스크랩 · 참여는 그 자리에서 켜고 끄고, 섹터 · 날짜는 가운데 작은 창(10 · 11)이 떠요.
// - 카드 오른쪽 아래 책갈피는 스크랩이에요(표시는 이 브라우저에 lib/marks.ts, 12/10부터 DB에도 남겨요).
//   책갈피 옆 수는 DB가 센 값이에요(nest_scrap_many · set_nest_scrap). 못 읽으면 빼요.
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

  // 카드 하트 · 책갈피는 BoxCard가 카드 링크 밖에 얹어요.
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

      {/* 카드 칸은 남은 높이를 모두 쓰고, 페이지 번호는 맨 아래에 붙어요(12/10 석이 요청).
          한 쪽은 언제나 두 칸 × 두 줄이고 두 줄 높이가 같아서 모든 카드 크기가 같아요(카드가 1~3장인 쪽도 같은 크기).
          두 줄은 늘 남은 높이의 절반씩이라 쪽마다 카드 자리 · 페이지 번호 자리가 같아요(12/10 석이 요청). 카드 내용이 넘치면 관련 종목 칸 아래가 잘려요.
          앞 · 지금 · 다음 쪽은 한 줄에 나란히 놓여 높이도 같아요(SwipePages의 items-stretch). */}
      <div className="flex min-h-0 flex-1 flex-col gap-[11px] px-[16px] pt-[10px] pb-[4px]">
        {slice.length === 0 ? (
          <p className="px-[4px] py-[16px] text-[14px] text-[#999]">
            {emptyText(board, "닫힌", "아직 닫힌 둥지가 없어요.")}
          </p>
        ) : (
          <SwipePages
            current={current}
            pages={pages}
            onPage={(p) => setPage(p)}
            renderPage={(p) => (
              <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-[10px]">
                {shown.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE).map((e) => (
                  <BoxCard key={e.id} entry={e} board={board} />
                ))}
              </div>
            )}
          />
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

// 05 · 07과 같은 머리: 뒤로 · 키웃키웃 로고(제목, 누르지 않음) · 둥지 알림 종 · 키웃키웃 메뉴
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
      {/* 가운데 키웃키웃 로고는 제목이에요. 누르지 않아요(12/10 석이 요청, 12/8에 04로 가던 링크를 뺌). */}
      <div className="absolute top-[12px] left-1/2 h-[20px] w-[80px] -translate-x-1/2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/04/kiwoot-logo.svg"
          alt="키웃키웃"
          className="block h-[20px] w-[80px]"
        />
      </div>
      {/* 오른쪽: 둥지 알림 종(켜고 끄기) · 키웃키웃 메뉴(12/10 석이 요청). 간격은 03 · 04 머리 줄과 같은 20px. */}
      <div className="flex shrink-0 items-center gap-[20px]">
        <BellButton scope="nest" />
        <KiwootMenu />
      </div>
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
  const { query, setQuery, active, filter } = board;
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
      <FilterMenu board={board} filtered={filtered} />
    </div>
  );
}

// 필터 아이콘 아래 작은 목록(12/10 석이 요청, 05 관련 종목의 정렬 메뉴와 같은 모양). 예전 09 아래 시트를 대신해요.
// - 스크랩한 둥지만 · 참여한 둥지만: 누르면 바로 켜고 꺼요(체크 표시).
// - 섹터별 조회 · 날짜별 조회: 누르면 목록이 닫히고 화면 가운데 미니 팝업(10 섹터 · 11 날짜)이 떠요. '적용'을 누르면 바로 걸려요.
// - 초기화: 걸린 조건이 있을 때만 보여요.
function FilterMenu({ board, filtered }: { board: Board; filtered: boolean }) {
  const { filter, setFilter, openSheet, filterButton, active } = board;
  const [show, setShow] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!show) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setShow(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShow(false);
        filterButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [show, filterButton]);

  const item =
    "flex w-full items-center justify-between gap-[10px] rounded-[10px] px-[12px] py-[9px] text-left text-[14px] leading-[1.2]";
  const toggle = (key: "scrapOnly" | "joinedOnly", label: string) => {
    const on = filter[key];
    return (
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={on}
        onClick={() => setFilter({ ...filter, [key]: !on })}
        className={`${item} ${on ? "bg-[#f4f1ff] font-bold text-[#6a42de]" : "font-medium text-[#222]"}`}
      >
        {label}
        {on && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/figma/05/icon-check-14.svg"
            alt=""
            className="size-[14px] shrink-0"
          />
        )}
      </button>
    );
  };
  const popup = (
    page: "sector" | "date",
    label: string,
    value: string | null,
  ) => (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="dialog"
      onClick={() => {
        setShow(false);
        openSheet(page);
      }}
      className={`${item} ${value ? "font-bold text-[#6a42de]" : "font-medium text-[#222]"}`}
    >
      <span className="flex min-w-0 flex-col gap-[2px]">
        {label}
        {value && (
          <span className="truncate text-[12px] font-medium text-[#8a83b0]">
            {value}
          </span>
        )}
      </span>
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="size-[14px] shrink-0"
        fill="none"
        stroke="#999"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m6 3.5 4.5 4.5L6 12.5" />
      </svg>
    </button>
  );

  return (
    <div ref={boxRef} className="relative shrink-0">
      <button
        ref={filterButton}
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={active > 0 ? `조회 조건 ${active}개 적용 중` : "조회 조건"}
        aria-haspopup="menu"
        aria-expanded={show}
        className={`flex size-[34px] shrink-0 items-center justify-center rounded-full active:bg-[#f4f1ff] ${
          show ? "bg-[#f4f1ff]" : "bg-white"
        } ${filtered || filter.scrapOnly ? "ring-[1.5px] ring-[#6a42de]" : "ring-1 ring-[#ece9f7]"}`}
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          fill="none"
          stroke={show ? "#6a42de" : "#555"}
          strokeWidth="1.8"
          strokeLinecap="round"
          className="size-[17px]"
        >
          <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
        </svg>
      </button>
      {show && (
        <div
          role="menu"
          aria-label="조회 조건"
          className="absolute top-[calc(100%+8px)] right-0 z-30 flex w-[188px] flex-col gap-[2px] rounded-[14px] border border-[#e5e3f5] bg-white p-[6px] tracking-[-0.02em] shadow-[0px_6px_20px_0px_rgba(51,38,102,0.14)]"
        >
          {toggle("scrapOnly", "스크랩한 둥지만")}
          {toggle("joinedOnly", "참여한 둥지만")}
          <i
            aria-hidden
            className="mx-[8px] my-[3px] block h-px bg-[#eeecf6]"
          />
          {popup("sector", "섹터별 조회", sectorSummary(filter.sectors))}
          {popup(
            "date",
            "날짜별 조회",
            filter.dayFrom && filter.dayTo
              ? dayRangeLabel(filter.dayFrom, filter.dayTo)
              : null,
          )}
          {active > 0 && (
            <>
              <i
                aria-hidden
                className="mx-[8px] my-[3px] block h-px bg-[#eeecf6]"
              />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFilter(NO_FILTER);
                  setShow(false);
                  filterButton.current?.focus();
                }}
                className={`${item} font-medium text-[#999]`}
              >
                조건 모두 풀기
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// 카드 + 왼쪽 아래 하트 · 오른쪽 아래 책갈피(스크랩). 둘 다 카드 링크 밖의 버튼이라 눌러도 둥지로 들어가지 않아요
// (12/10 석이: 하트가 카드 링크 안에 있어 누르면 둥지로 들어갔어요).
// 하트는 이 브라우저 이용자가 누른 둥지만 빨갛게 채워요(둥지 게시물의 하트와 같은 규칙). 수는 DB가 센 값, 못 읽으면 빼요.
function BoxCard({ entry, board }: { entry: BoardEntry; board: Board }) {
  const on = board.scraps.has(entry.id);
  const count = board.scrapCount(entry);
  const liked = board.liked(entry.id);
  const likes = board.likeCount(entry);
  return (
    <div className="relative h-full min-h-0 min-w-0">
      {entry.card}
      <button
        type="button"
        onClick={() => board.toggleLike(entry.id)}
        aria-pressed={liked}
        aria-label={`${liked ? "공감 취소" : "공감"}${likes !== null ? `, 하트 ${likes}` : ""}`}
        className="absolute bottom-[8px] left-[11px] flex h-[26px] min-w-[26px] items-center justify-center gap-[3px] text-[12px] text-[#666]"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]">
          <path
            d="M12 20.3s-7.6-4.6-8.9-9.6C2.3 7.5 4.3 4.6 7.4 4.6c1.9 0 3.5 1 4.6 2.6 1.1-1.6 2.7-2.6 4.6-2.6 3.1 0 5.1 2.9 4.3 6.1-1.3 5-8.9 9.6-8.9 9.6Z"
            fill={liked ? "#ff4d6d" : "none"}
            stroke={liked ? "#ff4d6d" : "#999"}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
        {likes !== null && (
          <span aria-hidden>{likes.toLocaleString("ko-KR")}</span>
        )}
      </button>
      <button
        type="button"
        onClick={() => board.toggleScrap(entry.id)}
        aria-pressed={on}
        aria-label={`${on ? "스크랩 취소" : "스크랩"}${count !== null ? `, 스크랩 ${count}` : ""}`}
        className="absolute right-[9px] bottom-[8px] flex h-[26px] min-w-[26px] items-center justify-center gap-[3px] text-[12px] text-[#666]"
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
        {count !== null && (
          <span aria-hidden>{count.toLocaleString("ko-KR")}</span>
        )}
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

// 카드 묶음을 좌우로 넘겨요(12/9 석이 요청: 뚝뚝 끊기지 않고 앞뒤 쪽이 이어지게).
// 앞 쪽 · 지금 쪽 · 다음 쪽을 한 줄에 나란히 그려 두고, 끄는 동안 줄 전체가 손가락을 따라와 옆 쪽이 보여요.
// 놓으면 갈 쪽까지(또는 제자리로) 미끄러진 뒤에 쪽 번호를 바꿔요. 트랙패드 옆 밀기도 같은 모양으로 넘어가요.
// 세로 스크롤은 브라우저에 맡기고(touch-action: pan-y), 옆으로 8px 넘게 움직인 뒤에야 끌기로 봐요.
// 그래서 카드 · 책갈피를 그냥 누르는 것은 그대로 돼요. 끈 뒤에 오는 누름은 막아요.
const SLIDE_MS = 280;
const PAGE_GAP = 16;

function SwipePages({
  current,
  pages,
  onPage,
  renderPage,
}: {
  current: number;
  pages: number;
  onPage: (p: number) => void;
  renderPage: (p: number) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{
    id: number;
    x: number;
    y: number;
    dragging: boolean;
    lastX: number;
    lastT: number;
    vx: number;
  } | null>(null);
  const swallowClick = useRef(false);
  const wheel = useRef({ sum: 0, lockUntil: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  // 미끄러지는 중이면 갈 쪽(제자리로 돌아가면 current)
  const [sliding, setSliding] = useState<number | null>(null);

  const shown = [current - 1, current, current + 1].filter(
    (p) => p >= 1 && p <= pages,
  );
  const at = shown.indexOf(current);
  const goal = sliding === null ? at : shown.indexOf(sliding);

  const slideTo = (to: number) => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setDragging(false);
    setDx(0);
    if (reduce) {
      if (to !== current) onPage(to);
      return;
    }
    setSliding(to);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      // 쪽 번호 바꾸기와 위치 되돌리기를 한 번에 그려서, 보이는 자리는 그대로예요.
      setSliding(null);
      if (to !== current) onPage(to);
    }, SLIDE_MS);
  };

  const end = (e: React.PointerEvent<HTMLDivElement>, cancel: boolean) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    if (!s.dragging) return;
    const width = box.current?.clientWidth ?? 0;
    const to = cancel
      ? null
      : releaseTarget(
          e.clientX - s.x,
          e.clientY - s.y,
          s.vx,
          width,
          current,
          pages,
        );
    slideTo(to ?? current);
  };

  return (
    <div
      ref={box}
      className="flex min-h-0 flex-1 touch-pan-y flex-col overflow-hidden select-none"
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (sliding !== null) return;
        swallowClick.current = false;
        start.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          dragging: false,
          lastX: e.clientX,
          lastT: e.timeStamp,
          vx: 0,
        };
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
        const dt = e.timeStamp - s.lastT;
        if (dt > 0) s.vx = 0.8 * ((e.clientX - s.lastX) / dt) + 0.2 * s.vx;
        s.lastX = e.clientX;
        s.lastT = e.timeStamp;
        setDx(dragOffset(mx, current, pages, box.current?.clientWidth ?? 0));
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
        if (now < w.lockUntil || sliding !== null) return;
        w.sum += e.deltaX;
        if (Math.abs(w.sum) < WHEEL_MIN) return;
        const to = w.sum > 0 ? current + 1 : current - 1;
        w.sum = 0;
        w.lockUntil = now + 600; // 한 번 밀기에 한 쪽만
        if (to >= 1 && to <= pages) slideTo(to);
      }}
    >
      <div
        className="flex min-h-0 flex-1 items-stretch"
        style={{
          gap: PAGE_GAP,
          transform: `translateX(calc(${-goal} * (100% + ${PAGE_GAP}px) + ${dx}px))`,
          transition:
            dragging || sliding === null
              ? "none"
              : `transform ${SLIDE_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)`,
        }}
      >
        {shown.map((p) => (
          <div
            key={p}
            className="flex min-h-0 w-full shrink-0 flex-col"
            aria-hidden={p !== current || undefined}
            inert={p !== current || undefined}
          >
            {renderPage(p)}
          </div>
        ))}
      </div>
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

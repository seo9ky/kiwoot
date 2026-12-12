"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CountryLabel } from "@/components/community/Flags";
import { StoryIconView } from "@/components/StoryIconView";
import { BOX_STOCKS, MIN_CASES } from "@/lib/cases";
import type { BoardStock, NestBoardItem } from "@/lib/nests";
import { votePercent } from "@/lib/room";
import { sectorIcon } from "@/lib/sector-icons";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import { stockLogo } from "@/lib/stock-logos";
import type { StoryRing } from "@/lib/stories";
import type { TallyRow } from "@/lib/tally";

// 그림 주소의 v: 빈 그림을 하루 동안 기억한 브라우저(12/10, 358 · 359번 회색 원)가 새 주소로 다시 받게 올린 값이에요.
const THUMB_VERSION = 1;

// 08 둥지 보관함의 카드 한 장(12/8 석이 요청, 설문 시안 '둥지 보관함'). 두 칸 × 두 줄 격자의 한 칸이에요.
// 12/10 오후 석이 요청: 05 · 07 둥지 화면을 줄여 넣은 모양으로 바꿨어요. 저녁에 흰 카드 하나로 합쳤어요(아래 Link 안 주석). 그 전 모양: 연보라 바탕 위 흰 칸 둘:
//   ① 키무새 게시물 축소판(머리: 원 · 국기 · 나라 / 연 시각 · 조회수 N, 12/10 오후부터 흰 칸 안 · '미국, 제목' 두 줄 · 한 줄 요약 두 줄 ·
//   섹터 칩 한 줄 + 'AI 요약' · 하트 · 책갈피, 남는 높이는 게시물 칸이 가져요) → ② 관련 종목 축소판(2종목 높이 고정)('관련 종목 N' · 위 2종목의 과거 신호 · 투표 결과).
//   키무새 이름 줄 · 팔로우 · 원문 보기 · 검색 · 필터 · 머리 줄 · 채팅 입력창은 넣지 않아요.
// (아래 줄들은 그 전 모양의 기록이에요. 다르면 이 줄이 맞아요.)
// 참여자 · 모이 수는 12/10 석이 요청으로 뺐어요(닫힌 둥지의 채팅은 보이지 않아서 12/8에 채팅 수를 먼저 뺐어요).
// 자리 고정(12/10 석이 요청, 첫 쪽 왼쪽 위 카드 기준): 제목은 늘 두 줄 자리(38px), 섹터 칩은 한 줄(22px).
// 칩이 한 줄에 다 들어가지 않으면 들어가는 만큼만 보이고 나머지는 '+N'으로 줄여요(SectorRow, 섹터 이름은 읽기 글에 다 있어요).
// 그래서 관련 종목 칸은 어느 카드에서나 같은 높이에서 시작해요. 12/10 낮에 칩을 모두 보이게 했다가 카드마다 칸 높이가 달라져 되돌렸어요.
// 스크랩(책갈피)은 카드 링크 밖의 버튼이라 NestBox가 카드 오른쪽 아래에 얹어요. 그 옆 스크랩 수(nest_scrap_many)도 NestBox가 그려요.
// 수는 모두 DB가 센 값이에요: 하트 nest_like_many, 투표 vote_tally. 못 읽은 수는 빼요(지어낸 숫자 금지).
// 브라우저 부품이에요(12/10): 서버가 카드 332장의 화면 조각을 다 실어 보내면 보관함이 4MB가 넘어 느려서,
// 서버는 카드에 필요한 값만 넘기고 그리기는 브라우저가 해요. 원 안 그림은 /nest-thumb/<id>에서 따로 받아요.
// 하트도 카드 링크 밖의 버튼이라 NestBox가 왼쪽 아래에 얹어요(12/10 석이: 하트만 눌러도 둥지로 들어가던 것을 고침).
// 내가 누른 둥지만 빨갛게 채워요(12/10 석이: 둥지 게시물과 다르게 보이던 것을 고침).

const BLUE = "#1c4fde";
const PINK = "#e22d72";

const CHIP =
  "flex h-[20px] shrink-0 items-center gap-[2px] rounded-[10px] bg-[#f0ebfc] pr-[6px] pl-[4px] text-[10px] font-medium whitespace-nowrap text-[#5b3fd6]";

function Chip({ name }: { name: string }) {
  const icon = sectorIcon(name);
  return (
    <span className={CHIP}>
      {icon && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={icon}
          alt=""
          width={12}
          height={12}
          className="size-[12px] shrink-0"
        />
      )}
      <span>{name}</span>
    </span>
  );
}

// 섹터 칩 한 줄: 숨긴 자리에서 칩마다 폭을 재고, 카드 폭에 들어가는 만큼만 보여요. 남으면 '+N' 칩.
// 하나도 다 들어가지 않으면 첫 칩만 두고 글자를 '…'로 줄여요.
const GAP = 4;
function SectorRow({ names }: { names: string[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(names.length);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const measure = measureRef.current;
    if (!box || !measure) return;
    const fit = () => {
      const kids = Array.from(measure.children) as HTMLElement[];
      const widths = kids.slice(0, names.length).map((k) => k.offsetWidth);
      const plus = kids[names.length]?.offsetWidth ?? 30;
      const room = box.clientWidth;
      let used = 0;
      let k = 0;
      for (; k < widths.length; k++) {
        const next = used + (k > 0 ? GAP : 0) + widths[k];
        const rest = k + 1 < widths.length ? GAP + plus : 0;
        if (next + rest > room) break;
        used = next;
      }
      setShown(Math.max(1, k));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [names]);

  const hidden = names.length - shown;
  return (
    <div
      ref={boxRef}
      className="relative flex h-[20px] shrink-0 gap-[4px] overflow-hidden"
    >
      {names.slice(0, shown).map((s, i) => (
        <span
          key={s}
          className={
            i === 0 && hidden > 0 && shown === 1
              ? "flex min-w-0"
              : "flex shrink-0"
          }
        >
          {i === 0 && shown === 1 && hidden > 0 ? (
            <span className={`${CHIP} min-w-0 shrink`}>
              {sectorIcon(s) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sectorIcon(s)!}
                  alt=""
                  width={12}
                  height={12}
                  className="size-[12px] shrink-0"
                />
              )}
              <span className="min-w-0 truncate">{s}</span>
            </span>
          ) : (
            <Chip name={s} />
          )}
        </span>
      ))}
      {hidden > 0 && <span className={CHIP}>+{hidden}</span>}
      {/* 폭을 재는 숨은 자리(보이지 않고 화면 읽기에서도 빠져요) */}
      <div
        ref={measureRef}
        aria-hidden
        className="invisible absolute top-0 left-0 flex gap-[4px]"
      >
        {names.map((s) => (
          <Chip key={s} name={s} />
        ))}
        <span className={CHIP}>+{names.length}</span>
      </div>
    </div>
  );
}

// 조회수(12/10 오후 석이 요청): DB nest_view_count()가 센 값(DB 변경 38번, 한 사람이 한 둥지에 1). 둥지 화면과 같은 수예요.
// 카드는 지금 쪽과 양옆 쪽만 그려져서, 그려진 카드만 한 번씩 읽고 이 탭에서 기억해요. 못 읽으면 빼요(지어낸 숫자 금지).
const viewMemo = new Map<number, number>();
// 한 줄 요약이 보일 줄 수(12/10 석이 요청). 카드 높이가 화면마다 달라서, 전에는 '최대 4줄'로 두고 모자라면
// 글자 가운데가 잘렸어요. 게시물 칸에서 머리 · 제목 · 섹터 칩 줄을 뺀 높이에 들어가는 줄 수만 보이고,
// 글이 더 길면 마지막 줄 끝이 '…'이 돼요(line-clamp). 한 줄도 안 들어가면 요약을 빼요.
const SUMMARY_LINE = 14; // 요약 한 줄 높이
const SUMMARY_MAX = 4;
// 요약 글 말고 게시물 칸에 늘 있는 높이: 머리 40 + 제목 위 8 + 요약 위 4 + 칩 위 7 + 칩 20 + 남는 높이 최소 8
const POST_FIXED = 40 + 8 + 4 + 7 + 20 + 8;

function useSummaryLines() {
  const boxRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const [lines, setLines] = useState(SUMMARY_MAX);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const title = titleRef.current;
    if (!box || !title) return;
    const measure = () => {
      const room = box.clientHeight - POST_FIXED - title.offsetHeight;
      // 글꼴 반올림으로 1px 모자라 한 줄이 빠지지 않게 1px 봐줘요.
      const fit = Math.floor((room + 1) / SUMMARY_LINE);
      setLines(Math.max(0, Math.min(SUMMARY_MAX, fit)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(title);
    return () => ro.disconnect();
  }, []);
  return { boxRef, titleRef, lines };
}

// 요약 글: 줄 수 안에 다 들어가면 그대로, 넘치면 '… 더보기'까지 들어가는 데서 글을 끊어요(12/10 석이 요청:
// '…'만 있으면 뒤에 글이 더 있는지 알기 어려워요). 카드 전체가 둥지로 가는 링크라 '더보기'는 따로 누르는 버튼이 아니에요.
// 끊을 자리는 보이지 않는 같은 폭의 글 상자로 재요(글자 수를 반씩 좁혀 가며). 재기 전이나 못 잰 때는 line-clamp의 '…'로 보여요.
const MORE_MARK = "… ";
const MORE_WORD = "더보기";

function SummaryText({ text, lines }: { text: string; lines: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const measure = () => {
      const width = el.clientWidth;
      if (width <= 0) return;
      const max = lines * SUMMARY_LINE + 1;
      const probe = document.createElement("span");
      probe.className = "break-keep";
      probe.style.cssText = `position:absolute;left:0;top:0;visibility:hidden;display:block;width:${width}px`;
      host.appendChild(probe);
      probe.textContent = text;
      if (probe.offsetHeight <= max) {
        setCut(null);
      } else {
        let lo = 0;
        let hi = text.length;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          probe.textContent = text.slice(0, mid).trimEnd() + MORE_MARK + MORE_WORD;
          if (probe.offsetHeight <= max) lo = mid;
          else hi = mid - 1;
        }
        setCut(lo);
      }
      probe.remove();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, [text, lines]);

  return (
    <span
      ref={ref}
      className="min-w-0 flex-1 overflow-hidden break-keep"
      style={{
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        WebkitLineClamp: lines,
      }}
    >
      {cut === null ? (
        text
      ) : (
        <>
          {text.slice(0, cut).trimEnd()}
          {MORE_MARK}
          <span className="text-[#8a86a3]">{MORE_WORD}</span>
        </>
      )}
    </span>
  );
}

function useViewCount(nestId: number): number | null {
  const [views, setViews] = useState<number | null>(viewMemo.get(nestId) ?? null);
  useEffect(() => {
    if (viewMemo.has(nestId)) return;
    const db = getSupabaseBrowser();
    if (!db) return;
    let alive = true;
    void db
      .rpc("nest_view_count", { p_nest_id: nestId })
      .then(({ data, error }) => {
        if (error || data === null || data === undefined) return;
        const n = Number(data);
        if (!Number.isFinite(n)) return;
        viewMemo.set(nestId, n);
        if (alive) setViews(n);
      });
    return () => {
      alive = false;
    };
  }, [nestId]);
  return views;
}

export function NestBoxCard({
  nest,
  when,
  ring,
  tally,
  likes,
  open = false,
}: {
  nest: NestBoardItem;
  open?: boolean; // 열린 둥지(12/12부터 08에 늘 나와요). 투표 결과 자리에 '투표 진행 중'만 보여요.
  when: string; // 둥지가 열린 시각 "12/06 19:03"(서울)
  ring: StoryRing;
  tally: TallyRow[] | null; // 닫힌 둥지의 투표 결과(종목마다). 못 읽으면 null
  likes: number | null;
}) {
  const stocks = nest.topStocks.slice(0, BOX_STOCKS);
  // 닫힌 둥지의 결과에 그 종목 줄이 없으면 표가 없는 것이에요(vote_tally_many는 표가 있는 줄만 줘요).
  const tallyOf = (id: string): TallyRow | null =>
    tally
      ? (tally.find((t) => t.stockId === id) ?? {
          stockId: id,
          mine: null,
          up: 0,
          down: 0,
          held: 0,
        })
      : null;

  const views = useViewCount(nest.id);
  const { boxRef, titleRef, lines: summaryLines } = useSummaryLines();
  const title = nest.country
    ? `${nest.country === "KR" ? "한국" : "미국"}, ${nest.title}`
    : nest.title;
  return (
    <Link
      href={`/nest/${nest.id}`}
      aria-label={cardLabel(nest, when, likes, stocks, tallyOf, open, views)}
      className="flex h-full w-full flex-col overflow-hidden rounded-[20px] bg-white px-[11px] pt-[11px] pb-[8px] tracking-[-0.02em]"
    >
      {/* 흰 카드 하나(12/10 오후 석이 요청: 게시물 · 관련 종목을 칸으로 나누지 않고, 연보라 틀도 없앰).
          위: 키무새 게시물 축소판(머리 → 제목 → 요약 → 섹터 칩, 붙어 있음) / 남는 높이 / 가는 선 아래 관련 종목(2종목 높이 고정)
          / 맨 아래 하트 · 책갈피 줄(ACTION_BOTTOM). 키무새 이름 줄 · 팔로우 · 원문 보기는 넣지 않아요. */}
      <div ref={boxRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-[40px] shrink-0 items-center gap-[8px]">
          {/* 04와 같은 원(68px)을 40px로 줄여 그려요 */}
          <div className="size-[40px] shrink-0">
            <div className="origin-top-left scale-[0.5882]">
              <StoryIconView
                id={nest.id + 200000}
                nestId={nest.id}
                src={`/nest-thumb/${nest.id}?v=${THUMB_VERSION}`}
                ring={ring}
              />
            </div>
          </div>
          {/* 머리 글: 첫 줄 국기 · 나라 · '열린 둥지' | '닫힌 둥지' 꼬리표, 둘째 줄 연 시각 · 조회수.
              12/10 밤 석이 요청: 꼬리표를 나라 이름 오른쪽으로 옮겼어요. 전에는 열린 둥지만 둘째 줄 앞에 '열린 둥지 ·'를 붙여
              조회수가 카드 밖으로 잘렸고, '닫힌 둥지' 글은 없었어요. */}
          <div className="flex min-w-0 flex-col gap-[3px]">
            <span className="flex h-[15px] items-center gap-[5px]">
              <CountryLabel country={nest.country} />
              <span
                className={`flex h-[15px] shrink-0 items-center rounded-[5px] px-[5px] text-[9.5px] leading-none font-semibold whitespace-nowrap ${
                  open ? "bg-[#f0ebfc] text-[#6a42de]" : "bg-[#f1f1f4] text-[#888]"
                }`}
              >
                {open ? "열린 둥지" : "닫힌 둥지"}
              </span>
            </span>
            <span className="flex min-w-0 items-center gap-[3px] text-[10.5px] leading-[14px] whitespace-nowrap text-[#999]">
              <span>{when}</span>
              {views !== null && <span>· 조회수 {views.toLocaleString("ko-KR")}</span>}
            </span>
          </div>
        </div>
        <p ref={titleRef} className="mt-[8px] line-clamp-2 max-h-[34px] shrink-0 text-[13px] leading-[17px] font-bold tracking-[-0.03em] break-keep text-[#222]">
          {title}
        </p>
        {/* 들어가는 줄 수만 보이고, 더 길면 마지막 줄 끝이 '… 더보기'예요(useSummaryLines · SummaryText). 글 전체는 둥지 화면에 있어요. */}
        {nest.oneLine && summaryLines > 0 && (
          <p className="mt-[4px] flex min-h-0 shrink overflow-hidden text-[10px] leading-[14px] text-[#555]">
            <span aria-hidden className="w-[9px] shrink-0">
              •
            </span>
            <SummaryText text={nest.oneLine} lines={summaryLines} />
          </p>
        )}
        <div className="mt-[7px] flex h-[20px] shrink-0 items-center gap-[4px]">
          <div className="min-w-0 flex-1">
            <SectorRow names={nest.sectorNames} />
          </div>
          <AiMark />
        </div>
        {/* 남는 높이 */}
        <div aria-hidden className="min-h-[8px] flex-1" />
      </div>

      {/* 관련 종목 축소판(05 · 07 관련 종목 카드의 짜임). 2종목에 딱 맞춘 높이(137).
          게시물과 관련 종목 사이의 가로선은 뺐어요(12/11 석이 요청). 관련 종목 안의 종목 사이 선은 그대로예요. */}
      <div className="flex h-[137px] shrink-0 flex-col overflow-hidden pt-[8px]">
        <span className="text-[12px] leading-[16px] font-bold text-[#222]">
          관련 종목
          <span className="ml-[3px] text-[#6a42de]">
            {nest.stockCount.toLocaleString("ko-KR")}
          </span>
        </span>
        {stocks.length === 0 ? (
          <span className="py-[6px] text-[11px] text-[#999]">
            보여 줄 종목이 없어요
          </span>
        ) : (
          stocks.map((s, i) => (
            <StockBlock
              key={s.stockId}
              stock={s}
              tally={tallyOf(s.stockId)}
              open={open}
              first={i === 0}
            />
          ))
        )}
      </div>
      {/* 하트(왼쪽) · 책갈피(오른쪽) 줄 자리: 카드 링크 밖의 버튼이라 NestBox가 이 자리(맨 아래)에 얹어요. */}
      <div aria-hidden className="mt-[4px] h-[22px] shrink-0" />
    </Link>
  );
}

/** 하트 · 책갈피 줄의 아래쪽(카드 아래 끝에서 px): 카드 아래 여백. NestBox가 버튼을 여기에 얹어요. */
export const ACTION_BOTTOM = 8;


// 'AI 요약' 표시(둥지 게시물의 AiBadge를 줄인 것)
function AiMark() {
  return (
    <span className="flex shrink-0 items-center gap-[2px] text-[9px] leading-[12px] whitespace-nowrap text-[#999]">
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="size-[10px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      >
        <circle cx="8" cy="8" r="6.6" />
        <path d="M8 4.6v4.2" />
        <circle cx="8" cy="11.3" r="0.5" fill="currentColor" />
      </svg>
      AI 요약
    </span>
  );
}

// 종목 하나: 로고 · 이름, 과거 신호(하락 수 · 막대 · 상승 수), 투표 결과(내린다 % · 막대 · 오른다 %).
// 막대 굵기 5px(12/10 오후, 전에는 4px), 숫자 8.5px. 막대가 없을 때의 글은 막대 자리 가운데 연회색 칸(EmptyBar). 사례 5건 미만은 막대 대신 '근거 부족'.
function StockBlock({
  stock,
  tally,
  first,
  open = false,
}: {
  stock: BoardStock;
  tally: TallyRow | null;
  first: boolean;
  open?: boolean;
}) {
  const logo = stockLogo(stock.stockId);
  const pct = tally ? votePercent(tally.up, tally.down) : null;
  return (
    <div
      className={`flex flex-col ${first ? "pt-[4px]" : "border-t border-[#eceaf3] pt-[6px]"} pb-[5px]`}
    >
      <span className="flex items-center gap-[5px] text-[12px] leading-[16px] font-semibold text-[#222]">
        <span className="flex size-[16px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#eceaf3] text-[8.5px] font-bold text-[#777] ring-1 ring-[#eee]">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="size-full object-cover" />
          ) : (
            Array.from(stock.name)[0]
          )}
        </span>
        <span className="min-w-0 truncate">{stock.name}</span>
      </span>
      <Line label="과거 신호">
        {stock.cases >= MIN_CASES ? (
          <>
            <Num color={stock.down > 0 ? BLUE : "#999"} align="right">
              {stock.down}
            </Num>
            <Bar
              parts={[
                [stock.down, BLUE],
                [stock.none, "#dcdce2"],
                [stock.up, PINK],
              ]}
            />
            <Num color={stock.up > 0 ? PINK : "#999"} align="left">
              {stock.up}
            </Num>
          </>
        ) : (
          <EmptyBar>근거 부족 · {stock.cases}건</EmptyBar>
        )}
      </Line>
      <Line label={open ? "투표 중" : "투표 결과"}>
        {open ? (
          <EmptyBar>둥지에서 투표해요</EmptyBar>
        ) : pct ? (
          <>
            <Num color={BLUE} align="right">
              {pct.down}%
            </Num>
            <Bar
              parts={[
                [pct.down, BLUE],
                [pct.up, PINK],
              ]}
            />
            <Num color={PINK} align="left">
              {pct.up}%
            </Num>
          </>
        ) : (
          <EmptyBar>{tally ? "표 없음" : "불러오지 못함"}</EmptyBar>
        )}
      </Line>
    </div>
  );
}

function Line({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="mt-[3px] flex h-[12px] items-center gap-[3px] whitespace-nowrap">
      <span className="w-[40px] shrink-0 text-[9px] text-[#999]">{label}</span>
      {children}
    </span>
  );
}

function Num({
  color,
  align,
  children,
}: {
  color: string;
  align: "left" | "right";
  children: React.ReactNode;
}) {
  return (
    <span
      className="w-[21px] shrink-0 text-[8.5px] font-bold"
      style={{ color, textAlign: align }}
    >
      {children}
    </span>
  );
}

// 막대 자리에 막대 대신 글(표 없음 · 근거 부족 등): 숫자 칸 폭을 비워 두어 위아래 줄의 막대 자리와 맞춰요.
function EmptyBar({ children }: { children: React.ReactNode }) {
  return (
    <>
      <span aria-hidden className="w-[21px] shrink-0" />
      <span className="flex h-[12px] min-w-0 flex-1 items-center justify-center rounded-[6px] bg-[#f3f2f7] text-[8.5px] text-[#aaa]">
        {children}
      </span>
      <span aria-hidden className="w-[21px] shrink-0" />
    </>
  );
}

// 막대: 건수(또는 %)만큼 나눠요. 0인 칸은 그리지 않아요.
function Bar({ parts }: { parts: [number, string][] }) {
  return (
    <span className="flex h-[5px] min-w-0 flex-1 gap-[1.5px]">
      {parts
        .filter(([v]) => v > 0)
        .map(([v, c], i) => (
          <i
            key={i}
            className="block h-[5px] rounded-[2.5px]"
            style={{ flex: v, background: c }}
          />
        ))}
    </span>
  );
}

// 링크의 읽기 글: 제목, 나라, 시각, 수, 섹터, 종목마다 "○건 중 상승 ○ · 하락 ○ · 무반응 ○"와 투표 결과
function cardLabel(
  nest: NestBoardItem,
  when: string,
  likes: number | null,
  stocks: BoardStock[],
  tallyOf: (id: string) => TallyRow | null,
  open = false,
  views: number | null = null,
): string {
  const country =
    nest.country === "KR" ? "한국" : nest.country === "US" ? "미국" : null;
  const stockText = stocks.map((s) => {
    const sig =
      s.cases >= MIN_CASES
        ? `${s.cases}건 중 상승 ${s.up} · 하락 ${s.down} · 무반응 ${s.none}`
        : `${s.cases}건, 근거 부족`;
    const t = tallyOf(s.stockId);
    const pct = t ? votePercent(t.up, t.down) : null;
    if (open) return `${s.name} ${sig}, 투표 진행 중`;
    return `${s.name} ${sig}, 투표 결과 ${pct ? `내린다 ${pct.down}% · 오른다 ${pct.up}%` : "없음"}`;
  });
  return [
    `${open ? "열린" : "닫힌"} 둥지 ${nest.title}`,
    country,
    `${when} 열림`,
    views !== null ? `조회수 ${views}` : null,
    nest.sectorNames.length > 0 ? `섹터 ${nest.sectorNames.join(", ")}` : null,
    `관련 종목 ${nest.stockCount}`,
    ...stockText,
    likes !== null ? `하트 ${likes}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

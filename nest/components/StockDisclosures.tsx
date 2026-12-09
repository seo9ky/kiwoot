"use client";

// 05-1 종목 시트 '관련 공시'(12/8 석이 요청, 과거 신호와 투표 사이). DB 함수 stock_disclosures()(DB 변경 30번)로 읽어요.
// 둥지가 닫힌 때(열려 있으면 지금)까지 30일 안에 그 종목이 낸 공시를 모두, 새것부터(12/9 석이 요청. DB 변경 34번 전에는 60일 안 10개까지).
// AI 요약은 report/disclosure_summary.py가 종목마다 새것 몇 개만 만들어요. 요약이 없는 공시는 보고서명 · 항목 이름과 '원문 보기'만 보여요.
// 종목 시트가 화면에 고정돼 보이게, 목록 칸은 공시 2개 높이로 묶고 그 안에서 위아래로 스크롤해요(12/9 석이 요청, 관련 종목 목록과 같은 방식).
// 공시마다: 출처(SEC · DART) · 무슨 공시인지(AI 제목, 없으면 항목 이름) · 양식 · 접수일 · AI 요약(사실만, 숫자 없이).
// AI 요약에는 'AI 요약' 표시와 '원문 보기'를 늘 같이 둬요. 숫자는 원문에서 봐요.
// 30번 전이거나 못 읽으면 칸을 빼요. 공시는 신호 · 투표와 서로 읽지 않아요.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import { disclosureMeta, toDisclosures, type Disclosure } from "@/lib/disclosures";

export function StockDisclosures({
  nestId,
  stockId,
}: {
  nestId: number;
  stockId: string;
}) {
  const [list, setList] = useState<Disclosure[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await db.rpc("stock_disclosures", {
          p_nest_id: nestId,
          p_stock_id: stockId,
          p_limit: ALL,
        });
        if (!cancelled && !error) setList(toDisclosures(data));
      } catch {
        // 칸을 빼요
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nestId, stockId]);

  if (!list) return null;

  return (
    <section
      aria-label="관련 공시"
      className={`flex flex-col gap-[12px] rounded-[16px] bg-[#fafafc] p-[16px] ${
        list && list.length > VISIBLE ? "min-h-[180px] shrink" : "shrink-0"
      }`}
    >
      <div className="flex shrink-0 items-center justify-between gap-[8px]">
        <h4 className="text-[18px] leading-[1.2] font-medium text-[#222]">
          관련 공시
        </h4>
        <span className="text-[14px] leading-[1.2] text-[#666]">
          최근 30일
          {list.length > 0 && (
            <>
              {" "}
              <b className="font-bold text-[#222]">{list.length}건</b>
            </>
          )}
        </span>
      </div>

      {list.length === 0 ? (
        <p className="text-[14px] leading-[19px] text-[#666]">
          이 기간에 낸 공시가 없어요.
        </p>
      ) : (
        <DisclosureList
          list={list}
          open={open}
          onToggle={(id) => setOpen(open === id ? null : id)}
        />
      )}
    </section>
  );
}

// 한 번에 읽는 최대 수(DB 변경 34번의 한도, PostgREST 한 번 응답 한도와 같음).
const ALL = 1000;

// 보이는 공시 수. 이보다 많으면 칸 안에서 스크롤해요.
const VISIBLE = 2;

function DisclosureList({
  list,
  open,
  onToggle,
}: {
  list: Disclosure[];
  open: number | null;
  onToggle: (id: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [atEnd, setAtEnd] = useState(true);
  const scrolls = list.length > VISIBLE;

  // 칸 높이 = 둘째 공시의 아래 끝. 요약을 펼친 동안은 재지 않아요(펼친 글은 칸 안에서 스크롤).
  useLayoutEffect(() => {
    const ul = listRef.current;
    if (!scrolls || !ul) return;
    const measure = () => {
      if (open !== null) return;
      const item = ul.children[VISIBLE - 1] as HTMLElement | undefined;
      if (item) setHeight(item.offsetTop + item.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [scrolls, open, list]);

  const onScroll = () => {
    const box = boxRef.current;
    if (box) setAtEnd(box.scrollTop + box.clientHeight >= box.scrollHeight - 2);
  };
  useEffect(onScroll, [height, open]);

  return (
    <div className="relative flex min-h-0 flex-auto flex-col">
      <div
        ref={boxRef}
        onScroll={onScroll}
        style={scrolls && height ? { maxHeight: height } : undefined}
        className={
          scrolls
            ? "min-h-0 flex-auto touch-pan-y overflow-y-auto overscroll-y-contain"
            : undefined
        }
      >
        <ul ref={listRef} className="relative flex flex-col">
          {list.map((d, i) => (
            <DisclosureItem
              key={d.id}
              d={d}
              first={i === 0}
              expanded={open === d.id}
              onToggle={() => onToggle(d.id)}
            />
          ))}
        </ul>
      </div>
      {/* 아래에 더 있으면 끝을 흐리게: 스크롤할 수 있다는 표시 */}
      {scrolls && !atEnd && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[28px] bg-gradient-to-t from-[#fafafc] to-transparent"
        />
      )}
    </div>
  );
}

function DisclosureItem({
  d,
  first,
  expanded,
  onToggle,
}: {
  d: Disclosure;
  first: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const meta = disclosureMeta(d);
  return (
    <li
      className={`flex gap-[10px] ${first ? "" : "mt-[12px] border-t border-[#ececf2] pt-[12px]"}`}
    >
      <span
        className={`mt-[1px] flex h-[24px] shrink-0 items-center rounded-[6px] px-[7px] text-[13px] font-bold tracking-normal ${
          d.source === "sec"
            ? "bg-[#f0ebfc] text-[#6a42de]"
            : "bg-[#e9f0ff] text-[#2b54d6]"
        }`}
      >
        {d.source === "sec" ? "SEC" : "DART"}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={d.summary ? expanded : undefined}
          disabled={!d.summary}
          className="flex flex-col gap-[3px] text-left disabled:cursor-default"
        >
          <span className="flex w-full items-start justify-between gap-[6px]">
            <span className="text-[16px] leading-[22px] font-bold text-[#222]">
              {d.headline}
            </span>
            {d.summary && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/figma/05/icon-chevron-16.svg"
                alt=""
                width={16}
                height={16}
                className={`mt-[3px] size-[16px] shrink-0 opacity-60 transition-transform ${
                  expanded ? "-rotate-90" : "rotate-90"
                }`}
              />
            )}
          </span>
          {/* 날짜를 앞에 두고 늘 다 보이게, 긴 보고서명은 뒤에서 잘려요 */}
          <span className="flex min-w-0 items-center gap-[6px] text-[13px] leading-[18px] text-[#888]">
            {meta.date && (
              <span className="shrink-0 font-medium whitespace-nowrap text-[#666]">
                {meta.date}
              </span>
            )}
            {meta.date && meta.form && (
              <i aria-hidden className="h-[10px] w-px shrink-0 bg-[#d6d6de]" />
            )}
            <span className="min-w-0 truncate" title={meta.form}>
              {meta.form}
            </span>
          </span>
          {d.summary && (
            <span
              className={`text-[14px] leading-[20px] text-[#444] ${
                expanded ? "" : "line-clamp-2"
              }`}
            >
              {d.summary}
            </span>
          )}
        </button>
        <span className="flex items-center justify-between gap-[8px]">
          {d.summary ? (
            <span className="flex items-center gap-[3px] text-[11px] leading-[16px] text-[#999]">
              <i
                aria-hidden
                className="flex size-[12px] items-center justify-center rounded-full border border-[#bbb] text-[8px] leading-none font-bold not-italic"
              >
                !
              </i>
              AI 요약
            </span>
          ) : (
            <span />
          )}
          <a
            href={d.url}
            target="_blank"
            rel="noopener noreferrer"
            className="relative text-[13px] leading-[18px] font-medium text-[#6a42de] after:absolute after:-inset-[8px] after:content-['']"
          >
            원문 보기 &gt;
          </a>
        </span>
      </div>
    </li>
  );
}

"use client";

// 05-1 종목 시트 '관련 공시'(12/8 석이 요청, 과거 신호와 투표 사이). DB 함수 stock_disclosures()(DB 변경 30번)로 읽어요.
// 둥지가 닫힌 때(열려 있으면 지금)까지 30일 안에 그 종목이 낸 공시를 모두, 새것부터(12/9 석이 요청. DB 변경 34번 전에는 60일 안 10개까지).
// AI 요약은 report/disclosure_summary.py가 종목마다 새것 몇 개만 만들어요. 요약이 없는 공시는 보고서명 · 항목 이름과 '원문 보기'만 보여요.
// 종목 시트가 화면에 고정돼 보이게, 목록 칸은 공시 2개 높이로 묶고 그 안에서 위아래로 스크롤해요(12/9 석이 요청, 관련 종목 목록과 같은 방식).
// 공시마다: 출처(SEC · DART) · 무슨 공시인지(AI 제목, 없으면 항목 이름) · 양식 · 접수일 · AI 요약(사실만, 숫자 없이).
// AI 요약에는 'AI 요약' 표시와 '원문 보기'를 늘 같이 둬요. 숫자는 원문에서 봐요.
// 30번 전이거나 못 읽으면 칸을 빼요. 공시는 신호 · 투표와 서로 읽지 않아요.
// 공시 줄을 누르면 공시 화면이 겹쳐 떠요(12/9 동동 요청, DisclosureScreen): 제목 · 접수일 · 양식 · 항목 이름 → 'AI 요약' 칸(요약 전체) → 맨 아래 '원문 보기'.
// 요약 글은 새로 만들지 않고 DB에 받아 둔 글 그대로예요. 공시 원문은 DB에 없어서 화면에 싣지 않고 원문 사이트로 가는 버튼만 둬요.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import {
  disclosureMeta,
  secItemNames,
  toDisclosures,
  type Disclosure,
} from "@/lib/disclosures";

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

  const closeDetail = useCallback(() => setOpen(null), []);

  if (!list) return null;
  const detail = open === null ? null : list.find((d) => d.id === open);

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
        <DisclosureList list={list} onOpen={setOpen} />
      )}
      {detail && <DisclosureScreen d={detail} onClosed={closeDetail} />}
    </section>
  );
}

// 한 번에 읽는 최대 수(DB 변경 34번의 한도, PostgREST 한 번 응답 한도와 같음).
const ALL = 1000;

// 보이는 공시 수. 이보다 많으면 칸 안에서 스크롤해요.
const VISIBLE = 2;

function DisclosureList({
  list,
  onOpen,
}: {
  list: Disclosure[];
  onOpen: (id: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [atEnd, setAtEnd] = useState(true);
  const scrolls = list.length > VISIBLE;

  // 칸 높이 = 둘째 공시의 아래 끝.
  useLayoutEffect(() => {
    const ul = listRef.current;
    if (!scrolls || !ul) return;
    const measure = () => {
      const item = ul.children[VISIBLE - 1] as HTMLElement | undefined;
      if (item) setHeight(item.offsetTop + item.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [scrolls, list]);

  const onScroll = () => {
    const box = boxRef.current;
    if (box) setAtEnd(box.scrollTop + box.clientHeight >= box.scrollHeight - 2);
  };
  useEffect(onScroll, [height]);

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
              onOpen={() => onOpen(d.id)}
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
  onOpen,
}: {
  d: Disclosure;
  first: boolean;
  onOpen: () => void;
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
          onClick={onOpen}
          aria-haspopup="dialog"
          aria-label={`${d.headline} 공시 자세히 보기`}
          className="flex flex-col gap-[3px] text-left active:opacity-70"
        >
          <span className="flex w-full items-start justify-between gap-[6px]">
            <span className="text-[16px] leading-[22px] font-bold text-[#222]">
              {d.headline}
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/figma/05/icon-chevron-16.svg"
              alt=""
              width={16}
              height={16}
              className="mt-[3px] size-[16px] shrink-0 opacity-60"
            />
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
            <span className="line-clamp-2 text-[14px] leading-[20px] text-[#444]">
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

// 공시 화면: 종목 시트 위에 겹쳐 떠요(주소는 그대로, 뒤로를 누르면 종목 시트로).
// 위에서부터 출처 · 접수일 → 제목 → 양식과 항목 이름(DB에 있는 사실) → 'AI 요약' 칸(받아 둔 요약 전체) → 맨 아래 '원문 보기'.
// 숫자는 요약에 없어요. 숫자와 자세한 내용은 원문에서 봐요.
function DisclosureScreen({
  d,
  onClosed,
}: {
  d: Disclosure;
  onClosed: () => void;
}) {
  // 휴대폰의 뒤로 가기로도 닫혀요.
  const [pushed, setPushed] = useState(false);
  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", onClosed);
    const t = setTimeout(() => setPushed(true), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onClosed);
    };
  }, [onClosed]);
  const close = () => (pushed ? window.history.back() : onClosed());

  const meta = disclosureMeta(d);
  const items = d.source === "sec" ? secItemNames(d.items) : [];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="공시"
      className="fixed inset-0 z-[90] mx-auto flex max-w-[440px] flex-col bg-white pt-[calc(env(safe-area-inset-top)+8px)] tracking-[-0.02em]"
    >
      <div className="flex h-[44px] shrink-0 items-center px-[12px]">
        <button
          type="button"
          onClick={close}
          aria-label="뒤로"
          className="flex size-[44px] items-center justify-center active:opacity-60"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-[24px]"
            fill="none"
            stroke="#222"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      </div>

      <article className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-[24px] pt-[10px] pb-[calc(env(safe-area-inset-bottom)+32px)] max-[400px]:px-[18px]">
        <p className="flex items-center gap-[6px] text-[13px] leading-[18px] text-[#999]">
          <span
            className={`rounded-[4px] px-[6px] py-[1px] font-bold tracking-normal ${
              d.source === "sec"
                ? "bg-[#f0ebfc] text-[#6a42de]"
                : "bg-[#e9f0ff] text-[#2b54d6]"
            }`}
          >
            {d.source === "sec" ? "SEC" : "DART"}
          </span>
          <span className="min-w-0 truncate">{meta.date}</span>
        </p>
        <h1 className="mt-[10px] text-[23px] leading-[31px] font-bold break-keep text-[#222]">
          {d.headline}
        </h1>
        {meta.form && (
          <p className="mt-[8px] text-[14px] leading-[20px] break-words text-[#777]">
            {meta.form}
          </p>
        )}

        {d.summary ? (
          <section
            aria-label="AI 요약"
            className="mt-[20px] flex flex-col gap-[8px] rounded-[16px] border border-solid border-[#e6e1f7] bg-[#f8f6ff] px-[18px] py-[16px]"
          >
            <h2 className="flex items-center gap-[6px] text-[15px] leading-[20px] font-bold text-[#6a42de]">
              <svg viewBox="0 0 16 16" className="size-[15px]" aria-hidden>
                <path
                  d="M8 1l1.7 4.3L14 7l-4.3 1.7L8 13l-1.7-4.3L2 7l4.3-1.7z"
                  fill="currentColor"
                />
              </svg>
              AI 요약
            </h2>
            <p className="text-[16px] leading-[26px] break-keep text-[#444]">
              {d.summary}
            </p>
          </section>
        ) : (
          <p className="mt-[20px] rounded-[16px] bg-[#f7f7f9] px-[18px] py-[16px] text-[15px] leading-[23px] text-[#777]">
            이 공시는 AI 요약이 없어요. 내용은 원문에서 볼 수 있어요.
          </p>
        )}

        {items.length > 0 && (
          <section
            aria-label="공시 항목"
            className="mt-[26px] flex flex-col gap-[10px]"
          >
            <h2 className="text-[15px] leading-[20px] font-bold text-[#222]">
              이 공시에 담긴 항목
            </h2>
            <ul className="flex flex-col gap-[6px]">
              {items.map((name, i) => (
                <li
                  key={i}
                  className="flex text-[15px] leading-[23px] text-[#444]"
                >
                  <span className="w-[14px] shrink-0">•</span>
                  <span className="min-w-0 break-keep">{name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-[26px] text-[13px] leading-[19px] text-[#999]">
          요약에는 숫자를 넣지 않았어요. 숫자와 자세한 내용은 원문에서 확인해
          주세요.
        </p>
        <a
          href={d.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-[12px] flex h-[52px] shrink-0 items-center justify-center rounded-[14px] border border-solid border-[#d9d2f3] text-[15px] font-medium text-[#6a42de] active:opacity-70"
        >
          원문 보기 &gt;
        </a>
      </article>
    </div>,
    document.body,
  );
}

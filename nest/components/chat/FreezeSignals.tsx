"use client";

import { useRef, useState } from "react";
import { similarLabel } from "@/lib/room";
import type { StockRow } from "@/components/SignalBoard";

// 06-2 얼리기 카드 아래의 '양쪽 신호' 카드(12/10 동동 요청, 가안 · 석이 확인 필요).
// 채팅창이 얼어 있는 동안, 이 둥지의 종목 세 개까지 과거 신호를 옆으로 넘겨 봐요.
// 종목은 관련 종목 목록 순서(시가총액순)에서 사례가 충분한 앞 세 개예요. 등락이나 신호 건수로 고르지 않아요.
// 숫자는 종목 목록 · 종목 시트와 같은 DB 값(nest_signals) 그대로이고, 하락 · 무반응 · 상승을 늘 함께 보여요.
// 글은 정해 둔 문장 틀이에요. '종목 시트'를 누르면 그 종목의 종목 시트가 열려요(SignalBoard가 듣는 신호).

export const OPEN_STOCK_EVENT = "kiwoot:open-stock";
const MAX_CARDS = 3;

export function freezePicks(stocks: StockRow[]): StockRow[] {
  return stocks.filter((r) => r.enough).slice(0, MAX_CARDS);
}

const COLS = [
  { key: "down", label: "하락", color: "#1c4fde" },
  { key: "none", label: "무반응", color: "#666" },
  { key: "up", label: "상승", color: "#e22d72" },
] as const;

export function FreezeSignals({ stocks }: { stocks: StockRow[] }) {
  const picks = freezePicks(stocks);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState(0);
  if (picks.length === 0) return null;

  const go = (i: number) => {
    const row = rowRef.current;
    if (row) row.scrollTo({ left: row.clientWidth * i, behavior: "smooth" });
  };

  return (
    <div className="px-[12px] pb-[4px]">
      <div
        ref={rowRef}
        onScroll={(e) =>
          setAt(
            Math.round(
              e.currentTarget.scrollLeft / e.currentTarget.clientWidth,
            ),
          )
        }
        className="flex w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {picks.map((r, i) => (
          <article
            key={r.stockId}
            aria-label={`${r.name} 양쪽 신호 · ${r.cases}건 중 상승 ${r.up} · 하락 ${r.down} · 무반응 ${r.none} (${i + 1} / ${picks.length})`}
            className="w-full shrink-0 snap-start"
          >
            <div className="flex flex-col gap-[8px] rounded-[14px] border border-[#e2e2e2] bg-white px-[14px] py-[12px]">
              <div className="flex items-center justify-between gap-[8px]">
                <h3 className="min-w-0 truncate text-[16px] leading-[22px] font-bold text-[#222]">
                  {r.name} 양쪽 신호
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent(OPEN_STOCK_EVENT, { detail: r.stockId }),
                    )
                  }
                  className="-my-[6px] flex min-h-[32px] shrink-0 items-center text-[14px] leading-[18px] font-bold whitespace-nowrap text-[#001e5a]"
                >
                  종목 시트 &gt;
                </button>
              </div>
              <p className="text-[14px] leading-[18px] text-[#555]">
                기다리는 동안 {r.name}의 양쪽 신호를 보고 가세요
              </p>
              <div className="grid grid-cols-3 gap-[6px]">
                {COLS.map((c) => (
                  <div
                    key={c.key}
                    className="flex flex-col items-center gap-[2px] rounded-[10px] bg-[#f3f4f8] px-[4px] py-[8px]"
                  >
                    <span className="text-[13px] leading-[16px] text-[#666]">
                      {c.label}
                    </span>
                    <span
                      className="text-[16px] leading-[20px] font-bold"
                      style={{ color: r[c.key] > 0 ? c.color : "#999" }}
                    >
                      {r[c.key]}번
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[13px] leading-[16px] text-[#999]">
                {similarLabel(r.level)} {r.cases}번 기준이에요
              </p>
            </div>
          </article>
        ))}
      </div>
      {picks.length > 1 && (
        <div className="flex h-[20px] items-center justify-center gap-[2px]">
          {picks.map((r, i) => (
            <button
              key={r.stockId}
              type="button"
              onClick={() => go(i)}
              aria-label={`${r.name} 신호 보기`}
              aria-current={at === i}
              className="flex h-[20px] items-center px-[4px]"
            >
              <span
                className={`block h-[6px] rounded-full transition-[width,background-color] duration-200 ${at === i ? "w-[16px] bg-[#001e5a]" : "w-[6px] bg-[#c9cbd6]"}`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

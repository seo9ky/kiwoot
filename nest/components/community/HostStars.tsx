"use client";
/* eslint-disable @next/next/no-img-element */

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { withQuote } from "@/lib/live-quotes";
import { storageGet, storageSet } from "@/lib/safe-storage";
import { useLiveQuotes } from "./host-room-data";
import { FlashCell } from "./quote-flash";

// 영웅문S# 종목 채팅방의 별(관심종목)과 03 '즐겨보는 종목'의 '관심종목' 칸(12/10 동동 요청, 석이 확인 필요).
// 종목 채팅방에서 종목 이름 옆 별을 누르면 노랗게 차고, 03 '즐겨보는 종목'의 '관심종목'에 그 종목이 보여요.
// 다시 누르면 빠져요. 이 브라우저(localStorage `kiwoot-host-stars`)에만 남기고 서버 · DB에 보내지 않아요.
// 실제 영웅문S#의 관심종목과 이어지지 않아요. 등락률 · 값은 03의 다른 줄처럼 키움 현재가(DB live_quotes, 종목 id가 있는 종목)를 읽고,
// 못 읽으면 별을 누를 때 채팅방에 있던 값 그대로예요(새로 지은 숫자 없음).
// 01 설정 창의 '새 이용자로'에서 같이 지워요(lib/settings.ts).

export type StarStock = { name: string; rate: string; price: string; logo?: string; stockId?: string };

const KEY = "kiwoot-host-stars";
const EVENT = "kiwoot:host-stars";
let memory: string | null = null;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}
const raw = () => memory ?? storageGet(KEY) ?? "";

function parse(text: string): StarStock[] {
  try {
    const list: unknown = JSON.parse(text || "[]");
    if (!Array.isArray(list)) return [];
    return list.filter(
      (s): s is StarStock =>
        Boolean(s) && typeof s.name === "string" && typeof s.rate === "string" && typeof s.price === "string",
    );
  } catch {
    return [];
  }
}

function useStars(): StarStock[] {
  const text = useSyncExternalStore(subscribe, raw, () => "");
  return parse(text);
}

export function StarToggle({ stock }: { stock: StarStock }) {
  const stars = useStars();
  const on = stars.some((s) => s.name === stock.name);
  const toggle = () => {
    const rest = parse(raw()).filter((s) => s.name !== stock.name);
    const next = JSON.stringify(on ? rest : [stock, ...rest]);
    memory = storageSet(KEY, next) ? null : next;
    window.dispatchEvent(new Event(EVENT));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? `${stock.name} 관심종목 빼기` : `${stock.name} 관심종목 담기`}
      className="relative flex size-[24px] shrink-0 items-center justify-center after:absolute after:-inset-[8px] after:content-[''] active:opacity-60"
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill={on ? "#f5b400" : "none"} aria-hidden>
        <path
          d="m12 2.8 2.8 6 6.4.8-4.7 4.5 1.2 6.5L12 17.4l-5.7 3.2 1.2-6.5L2.8 9.6l6.4-.8L12 2.8Z"
          stroke={on ? "#f5b400" : "#999"}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

function Chip({ children, on, onClick }: { children: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={`flex h-[39px] shrink-0 items-center justify-center rounded-[19.5px] text-[15px] font-medium leading-[1.2] tracking-[-0.3px] whitespace-nowrap active:opacity-70 ${
        on ? "bg-[#333] px-[22px] text-white" : "border border-solid border-[#e2e2e2] bg-white px-[20.5px] text-[#666]"
      }`}
    >
      {children}
    </button>
  );
}

function Logo({ s }: { s: StarStock }) {
  const src = s.logo === "samsung" ? "/figma/04/logo-samsung.png" : s.logo?.startsWith("/") ? s.logo : null;
  if (s.logo === "skhynix")
    return (
      <span className="relative block size-[44px] shrink-0 overflow-clip rounded-full border border-solid border-[#e6e6ec] bg-white">
        <img
          src="/figma/04/logo-skhynix.png"
          alt=""
          draggable={false}
          className="absolute top-[9.25px] left-[6.5px] h-[23.5px] w-[29px] max-w-none object-contain"
        />
      </span>
    );
  if (src)
    return (
      <img
        src={src}
        alt=""
        draggable={false}
        className="block size-[44px] shrink-0 rounded-[22px] border border-solid border-[#e6e6ec] bg-white object-cover"
      />
    );
  return (
    <span className="flex size-[44px] shrink-0 items-center justify-center rounded-[22px] bg-[#eef0f6] text-[15px] font-bold leading-[1.2] tracking-[-0.3px] text-[#7a8194]">
      {s.name.slice(0, 1)}
    </span>
  );
}

// 03 종목 줄(HeroesHome의 StockRow)과 같은 모양이에요.
function Row({ s }: { s: StarStock }) {
  const up = s.rate.startsWith("+");
  const down = s.rate.startsWith("-");
  return (
    <div className="flex w-full shrink-0 items-center gap-[6px] py-[6px]">
      <Logo s={s} />
      <span className="min-w-0 truncate text-[17.5px] font-medium leading-[21px] tracking-[-0.35px] text-[#222]">{s.name}</span>
      <span className="h-px min-w-px flex-1" />
      <span className="flex shrink-0 flex-col items-end gap-[4px]">
        <FlashCell
          text={s.rate}
          className={`flex h-[29px] w-[100px] items-center justify-end rounded-[6px] px-[8px] text-[16px] font-medium leading-[1.2] tracking-[-0.32px] ${
            up ? "bg-[#fee] text-[#e22d72]" : down ? "bg-[#eaf1ff] text-[#1c4fde]" : "bg-[#f5f5f5] text-[#333]"
          }`}
        />
        <FlashCell text={s.price} className="text-[14px] leading-[1.2] tracking-[-0.28px] whitespace-nowrap text-[#666] mr-[-2px] rounded-[3px] px-[2px]" />
      </span>
    </div>
  );
}

/** 03 '즐겨보는 종목'의 알약 두 개와 몸통. children은 '최근조회'의 줄(피그마 그대로)이에요. */
export function FavStocks({ children }: { children: ReactNode }) {
  const stars = useStars();
  const quotes = useLiveQuotes(stars.flatMap((s) => (typeof s.stockId === "string" ? [s.stockId] : [])));
  // 고르기 전에는 관심종목이 있으면 '관심종목', 없으면 '최근조회'를 보여요.
  const [picked, setPicked] = useState<"recent" | "star" | null>(null);
  const tab = picked ?? (stars.length > 0 ? "star" : "recent");
  return (
    <>
      <div role="tablist" aria-label="즐겨보는 종목" className="flex gap-[7px]">
        <Chip on={tab === "recent"} onClick={() => setPicked("recent")}>
          최근조회
        </Chip>
        <Chip on={tab === "star"} onClick={() => setPicked("star")}>
          관심종목
        </Chip>
      </div>
      {tab === "recent" ? (
        children
      ) : stars.length > 0 ? (
        stars.map((s) => <Row key={s.name} s={s.stockId ? withQuote(s, quotes?.get(s.stockId)) : s} />)
      ) : (
        <p className="w-full py-[22px] text-center text-[15px] leading-[1.4] tracking-[-0.3px] text-[#999]">
          관심종목이 없어요.
          <br />
          커뮤니티 종목 채팅방에서 별을 눌러 담아요.
        </p>
      )}
    </>
  );
}

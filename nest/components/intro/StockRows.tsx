"use client";

import { Fragment } from "react";
import { KrBadge } from "@/components/community/Flags";
import { useLiveQuotes } from "@/components/community/host-room-data";
import { Img } from "@/components/community/Img";
import { withQuote } from "@/lib/live-quotes";
import { FlashCell } from "@/components/community/quote-flash";

// 03 영웅문S# 홈의 종목 줄('지금 이 순간' · '즐겨보는 종목'). HeroesHome.tsx에서 옮겼어요(12/10, 현재가를 읽으려고 브라우저 쪽으로).
// 값 · 등락률은 키움 현재가(lib/live-quotes.ts)이고, 못 읽으면 피그마의 시연용 값 그대로예요.

// 종목 그림: 받은 로고(원으로 자른 그림) · 흰 바탕 원 안 그림 · 글자 원
// round: 동동이 구해 온 네모 로고(public/logos/stocks, 12/9)를 통째로 원 안에 넣어요.
export type Logo = { kind: "img"; src: string } | { kind: "inset"; src: string } | { kind: "round"; src: string } | { kind: "text"; text: string };

function StockLogo({ logo, flag }: { logo: Logo; flag: boolean }) {
  return (
    <span className="relative block size-[44px] shrink-0">
      {logo.kind === "img" && (
        <Img src={logo.src} width={44} height={44} className="absolute top-0 left-0 block size-[44px]" />
      )}
      {logo.kind === "inset" && (
        <span className="absolute top-0 left-0 block size-[44px] overflow-clip rounded-[22px] border border-solid border-[#e6e6ec] bg-white">
          <Img
            src={logo.src}
            className="absolute top-[9.25px] left-[6.5px] block h-[23.5px] w-[29px] object-contain"
          />
        </span>
      )}
      {logo.kind === "round" && (
        <Img
          src={logo.src}
          width={44}
          height={44}
          className="absolute top-0 left-0 block size-[44px] rounded-[22px] border border-solid border-[#e6e6ec] bg-white object-cover"
        />
      )}
      {logo.kind === "text" && (
        <span className="absolute top-0 left-0 flex size-[44px] items-center justify-center rounded-[22px] bg-[#eef0f6] text-[15px] font-bold leading-[1.2] tracking-[-0.3px] text-[#7a8194]">
          {logo.text}
        </span>
      )}
      {flag && <KrBadge className="absolute top-[33px] left-[29px]" />}
    </span>
  );
}

// stockId(섹터 DB 파일의 id)가 있는 국내 종목은 키움 현재가 · 등락률을 읽어요(DB live_quotes). 못 읽으면 적어 둔 시연용 값.
export type Stock = { rank?: number; name: string; stockId?: string; logo: Logo; flag: boolean; rate: string; up: boolean; price: string };

function StockRow({ s }: { s: Stock }) {
  return (
    <div className="flex w-full shrink-0 items-center gap-[6px] py-[6px]">
      {s.rank !== undefined && (
        <span className="w-[18px] shrink-0 text-center text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#222]">
          {s.rank}
        </span>
      )}
      <StockLogo logo={s.logo} flag={s.flag} />
      <span className="min-w-0 truncate text-[17.5px] font-medium leading-[21px] tracking-[-0.35px] text-[#222]">
        {s.name}
      </span>
      <span className="h-px min-w-px flex-1" />
      <span className="flex shrink-0 flex-col items-end gap-[4px]">
        <FlashCell
          text={s.rate}
          className={`flex h-[29px] w-[100px] items-center justify-end rounded-[6px] px-[8px] text-[16px] font-medium leading-[1.2] tracking-[-0.32px] ${
            s.up ? "bg-[#fee] text-[#e22d72]" : s.rate.startsWith("-") ? "bg-[#eaf1ff] text-[#1c4fde]" : "bg-[#f5f5f5] text-[#333]"
          }`}
        />
        <FlashCell text={s.price} className="text-[14px] leading-[1.2] tracking-[-0.28px] whitespace-nowrap text-[#666] mr-[-2px] rounded-[3px] px-[2px]" />
      </span>
    </div>
  );
}

/** 종목 줄 묶음. 현재가는 한 번에 읽어요. viewing[i]가 있으면 i번째 줄 아래에 '조회중' 칸을 둬요. */
export function StockRows({ rows, viewing = [] }: { rows: Stock[]; viewing?: string[] }) {
  const ids = rows.flatMap((r) => (r.stockId ? [r.stockId] : []));
  const quotes = useLiveQuotes(ids);
  return (
    <>
      {rows.map((s, i) => (
        <Fragment key={s.name}>
          <StockRow s={s.stockId ? withQuote(s, quotes?.get(s.stockId)) : s} />
          {viewing[i] && <Viewing count={viewing[i]} />}
        </Fragment>
      ))}
    </>
  );
}

function Viewing({ count }: { count: string }) {
  return (
    <div className="flex h-[46px] w-full shrink-0 items-center rounded-[14px] bg-[#fafafc] px-[20px]">
      <span className="text-[15px] leading-[1.2] tracking-[-0.3px] whitespace-nowrap text-[#333]">
        {"🔥 "}
        <span className="text-[#6a42de]">{count}</span>
        {" 조회중"}
      </span>
    </div>
  );
}

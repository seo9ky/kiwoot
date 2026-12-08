"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ChatSheet,
  SHEET_HEIGHT,
  type SheetMode,
} from "@/components/ChatSheet";
import { SignalBoard, type StockRow } from "@/components/SignalBoard";
import { goBack } from "@/lib/nav-history";
import type { TallyRow } from "@/lib/tally";

// 05 열린 둥지의 몸통: 게시물과 관련 종목 카드, 아래의 실시간 채팅 시트.
// 시트 높이(05 반쯤 · 06 펼침 · 05-5 내림)를 여기서 들고 있어요.
export function NestRoom({
  nestId,
  open,
  closesAt,
  closedNote,
  stocks,
  minCases,
  voters,
  initialTally,
  isDemo,
  post,
}: {
  nestId: number;
  open: boolean;
  closesAt: string;
  closedNote: string;
  stocks: StockRow[];
  minCases: number;
  voters: number | null; // 닫힌 둥지에서 결과에 센 표를 낸 사람 수(없으면 null)
  initialTally: TallyRow[] | null; // 닫힌 둥지의 투표 결과(서버가 미리 읽음, 못 읽었으면 null)
  isDemo: boolean;
  post: ReactNode;
}) {
  // 닫힌 둥지는 채팅 기록을 바로 읽게 시트를 펼친 채로 시작해요(12/7 석이 요청).
  const [mode, setMode] = useState<SheetMode>(open ? "half" : "full");
  const bottom = mode === "mini" ? SHEET_HEIGHT.mini : SHEET_HEIGHT.half;

  return (
    <>
      <div
        className="flex flex-col gap-[8px] px-[19px] pt-[12px] max-[400px]:px-[12px]"
        style={{
          paddingBottom: `calc(${bottom + 8}px + env(safe-area-inset-bottom))`,
        }}
      >
        {post}
        <SignalBoard
          nestId={nestId}
          open={open}
          stocks={stocks}
          minCases={minCases}
          voters={voters}
          initialTally={initialTally}
          expanded={mode === "mini"}
          isDemo={isDemo}
        />
      </div>
      <ChatSheet
        nestId={nestId}
        open={open}
        closesAt={closesAt}
        closedNote={closedNote}
        mode={mode}
        onMode={setMode}
      />
    </>
  );
}

// 05 · 07 머리: 뒤로 · 키웃키웃 로고 · 더보기(모양만). 없는 둥지 화면(not-found.tsx)과 키무새 프로필도 같이 써요.
// 로고를 누르면 키웃키웃 홈(04 커뮤니티 탭)으로 가요. 그림은 그대로 두고 누르는 범위만 넓혀요.
export function NestHeader() {
  return (
    <header className="relative flex h-[44px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
      <BackButton />
      <Link
        href="/community"
        aria-label="키웃키웃 홈으로"
        className="absolute top-[9px] left-1/2 h-[20px] w-[80px] -translate-x-1/2 after:absolute after:-inset-[12px] after:content-['']"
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

// 뒤로: 앱 안에서 왔으면(08 목록 등) 그 화면으로, 주소로 바로 들어왔으면 04 커뮤니티 탭으로.
// 그림은 30px 그대로 두고 누르는 범위만 44px로 넓혀요.
function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="뒤로"
      onClick={() => goBack(router, "/community")}
      className="relative size-[30px] after:absolute after:-inset-[7px] after:content-['']"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/figma/04/icon-back.svg" alt="" className="size-[30px]" />
    </button>
  );
}

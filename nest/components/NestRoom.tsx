"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ChatSheet,
  SHEET_HEIGHT,
  type SheetMode,
} from "@/components/ChatSheet";
import { SignalBoard, type StockRow } from "@/components/SignalBoard";
import { ClosedNote } from "@/components/chat/KimusaeNote";
import { goBack } from "@/lib/nav-history";
import type { TallyRow } from "@/lib/tally";

// 05 열린 둥지의 몸통: 게시물과 관련 종목 카드, 아래의 실시간 채팅 시트.
// 시트 높이(05 반쯤 · 06 펼침 · 05-5 내림)를 여기서 들고 있어요.
// 07 닫힌 둥지는 채팅 시트를 그리지 않아요(12/8 석이: 닫힌 둥지의 채팅은 누구에게도 보이지 않음).
// 리포트(게시물 · 신호 · 공시)와 투표 결과만 보이고, 맨 아래에 키무새 안내 한 줄을 둬요.
// 화면 맨 아래 입력창 자리는 남기되 잠가 둬요(12/8 석이 요청: 입력창이 아예 사라지면 어색함).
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
  const [mode, setMode] = useState<SheetMode>("half");
  const bottom = !open
    ? CLOSED_BAR_HEIGHT
    : mode === "mini"
      ? SHEET_HEIGHT.mini
      : SHEET_HEIGHT.half;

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
          expanded={!open || mode === "mini"}
          isDemo={isDemo}
        />
        {!open && (
          <div className="overflow-hidden rounded-[16px]">
            <ClosedNote text={closedNote} />
          </div>
        )}
      </div>
      {!open && <ClosedInputBar />}
      {open && (
        <ChatSheet
          nestId={nestId}
          open={open}
          closesAt={closesAt}
          closedNote={closedNote}
          mode={mode}
          onMode={setMode}
        />
      )}
    </>
  );
}

// 07 닫힌 둥지의 잠긴 입력창: 채팅 시트의 입력 줄(56px)과 같은 높이 · 모양으로 화면 아래에 붙어요.
const CLOSED_BAR_HEIGHT = 56;

function ClosedInputBar() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px] border-t border-[#eeeef2] bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-[56px] items-center px-[12px] py-[8px]">
        <p className="flex flex-1 items-center justify-center gap-[6px] rounded-[18px] bg-[#f5f5f5] px-[14px] py-[8px] text-[14px] leading-[20px] text-[#666]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/05/icon-lock.svg" alt="" className="size-[14px]" />
          둥지가 닫혀 이제는 채팅할 수 없어요
        </p>
      </div>
    </div>
  );
}

// 05 · 07 머리: 뒤로 · 키웃키웃 로고 · 더보기(모양만). 없는 둥지 화면(not-found.tsx)도 같이 써요.
export function NestHeader() {
  return (
    <header className="relative flex h-[44px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
      <BackButton />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/figma/04/kiwoot-logo.svg"
        alt="키웃키웃"
        className="pointer-events-none absolute top-[9px] left-1/2 h-[20px] w-[80px] -translate-x-1/2"
      />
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

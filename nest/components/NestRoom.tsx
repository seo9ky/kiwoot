"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { draftNickname, savedNickname } from "@/lib/nickname";
import {
  ChatSheet,
  SHEET_HEIGHT,
  type SheetMode,
} from "@/components/ChatSheet";
import { SignalBoard, type StockRow } from "@/components/SignalBoard";
import { InputBar, type Blocked } from "@/components/chat/InputBar";
import { goBack } from "@/lib/nav-history";
import type { TallyRow } from "@/lib/tally";

// 05 열린 둥지의 몸통: 게시물과 관련 종목 카드, 아래의 실시간 채팅 시트.
// 시트 높이(05 반쯤 · 06 펼침 · 05-5 내림)를 여기서 들고 있어요.
// 07 닫힌 둥지는 채팅 시트를 그리지 않아요(12/8 석이: 닫힌 둥지의 채팅은 누구에게도 보이지 않음).
// 리포트(게시물 · 신호 · 공시)와 투표 결과만 보이고, 화면 맨 아래에 열린 둥지와 같은 입력 줄을 잠가 둬요
// (12/8 석이 요청. 키무새 안내 줄과 '투표 마감 · N명 참여'는 뺐어요).
export function NestRoom({
  nestId,
  open,
  closesAt,
  closedNote,
  stocks,
  minCases,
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
      {/* 07 닫힌 둥지는 화면을 고정하고 관련 종목 목록만 스크롤해요(12/8 석이 요청).
          data-fixed-room이 있으면 둥지 화면의 main이 화면 높이로 묶여요(page.tsx). 창이 아주 낮아
          카드가 최소 높이(280px)도 못 받으면 이 칸이 대신 스크롤돼요. */}
      <div
        data-fixed-room={open ? undefined : ""}
        className={`flex flex-col gap-[8px] px-[19px] pt-[12px] max-[400px]:px-[12px] ${
          open ? "" : "min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
        }`}
        style={{
          paddingBottom: `calc(${bottom + 8}px + env(safe-area-inset-bottom))`,
        }}
      >
        <div className="shrink-0">{post}</div>
        <SignalBoard
          nestId={nestId}
          open={open}
          stocks={stocks}
          minCases={minCases}
          initialTally={initialTally}
          expanded={!open || mode === "mini"}
          isDemo={isDemo}
        />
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

// 07 닫힌 둥지의 잠긴 입력창: 열린 둥지의 입력 줄(InputBar)을 그대로 쓰고, 막힌 모양(자물쇠 + 안내)으로 둬요(12/8 석이 요청).
// 입력 줄 높이는 54px(위 선 1 + 위아래 8 + 38)예요.
const CLOSED_BAR_HEIGHT = 54;
const CLOSED: Blocked = { kind: "closed" };
const noop = () => {};

function ClosedInputBar() {
  // 내 프로필 그림: 열린 둥지 입력창과 같은 닉네임(정해졌으면 그것, 아니면 이 브라우저의 임시 닉네임)으로 골라요.
  const [nickname, setNickname] = useState("");
  useEffect(() => {
    const t = setTimeout(
      () => setNickname(savedNickname() ?? draftNickname()),
      0,
    );
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px] bg-white pb-[env(safe-area-inset-bottom)]">
      <InputBar
        nickname={nickname}
        locked
        editorOpen={false}
        onToggleEditor={noop}
        onNickname={noop}
        text=""
        onText={noop}
        blocked={CLOSED}
        pending={false}
        onSubmit={noop}
      />
    </div>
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

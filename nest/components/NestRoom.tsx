"use client";

import { useState, type ReactNode } from "react";
import {
  ChatSheet,
  SHEET_HEIGHT,
  type SheetMode,
} from "@/components/ChatSheet";
import { SignalBoard, type StockRow } from "@/components/SignalBoard";

// 05 열린 둥지의 몸통: 게시물과 관련 종목 카드, 아래의 실시간 채팅 시트.
// 시트 높이(05 반쯤 · 06 펼침 · 05-5 내림)를 여기서 들고 있어요.
export function NestRoom({
  nestId,
  open,
  closesAt,
  closedNote,
  stocks,
  widenedNote,
  isDemo,
  post,
}: {
  nestId: number;
  open: boolean;
  closesAt: string;
  closedNote: string;
  stocks: StockRow[];
  widenedNote: string | null;
  isDemo: boolean;
  post: ReactNode;
}) {
  const [mode, setMode] = useState<SheetMode>("half");
  const bottom = mode === "mini" ? SHEET_HEIGHT.mini : SHEET_HEIGHT.half;

  return (
    <>
      <div
        className="flex flex-col gap-[8px] px-[19px] pt-[12px]"
        style={{
          paddingBottom: `calc(${bottom + 8}px + env(safe-area-inset-bottom))`,
        }}
      >
        {post}
        <SignalBoard
          nestId={nestId}
          open={open}
          stocks={stocks}
          expanded={mode === "mini"}
          onShowAll={() => setMode("mini")}
          widenedNote={widenedNote}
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

"use client";
/* eslint-disable @next/next/no-img-element */

import type { PointerEvent as ReactPointerEvent } from "react";
import { SheetLeftTime } from "./clock";

// 채팅 시트 손잡이와 머리(피그마 177:38706). 손잡이·머리를 끌거나 누르면 높이가 바뀌고,
// 키보드·화면 읽기는 손잡이 버튼(aria-expanded)으로 바꿔요.
export type Counts = { feeds: number; chats: number; people: number | null };

// 사람 수는 들어오자마자 SQL이 센 실제 수(Presence + 최근 활동한 가상 이용자)를 그대로 보여요.
// 12/10 동동 요청으로 1부터 올라가는 움직임(0.9초)이 있었는데, 12/11 석이 요청으로 뺐어요(원래 뜻은 '둥지가 막 열렸을 때'였어요.
// 막 열린 둥지는 가상 이용자가 들어오면서 실제 수가 저절로 작은 수부터 올라가요).
function Count({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: number;
}) {
  const text = value.toLocaleString("ko-KR");
  return (
    <span
      className="flex items-center gap-[4px]"
      aria-label={`${label} ${text}`}
    >
      <img
        src={icon}
        alt=""
        draggable={false}
        className="size-[16px] shrink-0"
      />
      <span aria-hidden className="tabular-nums">
        {text}
      </span>
    </span>
  );
}

export function SheetHeader({
  open,
  expanded,
  toggleLabel,
  closesAt,
  counts,
  onToggle,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
}: {
  open: boolean;
  expanded: boolean;
  toggleLabel: string;
  closesAt: string;
  counts: Counts | null;
  onToggle: () => void;
  onDragStart: (e: ReactPointerEvent<HTMLElement>) => void;
  onDragMove: (e: ReactPointerEvent<HTMLElement>) => void;
  onDragEnd: (e: ReactPointerEvent<HTMLElement>) => void;
  onDragCancel: () => void;
}) {
  return (
    <div
      onPointerDown={onDragStart}
      onPointerMove={onDragMove}
      onPointerUp={onDragEnd}
      onPointerCancel={onDragCancel}
      onLostPointerCapture={onDragCancel}
      className="shrink-0 cursor-grab touch-none select-none"
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={toggleLabel}
        // 누르기·끌기는 위의 손가락 처리가 맡고, 키보드(Enter·Space)만 여기서 바꿔요.
        onClick={(e) => {
          if (e.detail === 0) onToggle();
        }}
        className="flex h-[16px] w-full items-center justify-center outline-none focus-visible:bg-[#f5f3ff]"
      >
        <i className="h-[4px] w-[36px] rounded-[2px] bg-[#e2e2e2]" />
      </button>
      <div className="flex h-[40px] items-center justify-between gap-[8px] px-[25px]">
        <div className="flex min-w-0 items-center gap-[10px]">
          <h2 className="shrink-0 text-[18px] leading-[22px] font-bold text-[#222]">
            {open ? "실시간 채팅" : "채팅 기록"}
          </h2>
          {open && <SheetLeftTime closesAt={closesAt} />}
        </div>
        {counts && (
          <div className="flex shrink-0 items-center gap-[10px] text-[14px] leading-[18px] whitespace-nowrap text-[#666]">
            {counts.people !== null && (
              <Count
                icon="/figma/06/icon-people.svg"
                label={open ? "지금 채팅방에 있는 사람" : "참여"}
                value={counts.people}
              />
            )}
            <Count
              icon="/figma/06/icon-moi.svg"
              label="모이"
              value={counts.feeds}
            />
            <Count
              icon="/figma/06/icon-chat.svg"
              label="채팅"
              value={counts.chats}
            />
          </div>
        )}
      </div>
    </div>
  );
}

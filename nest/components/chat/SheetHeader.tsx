"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { SheetLeftTime } from "./clock";

// 채팅 시트 손잡이와 머리(피그마 177:38706). 손잡이·머리를 끌거나 누르면 높이가 바뀌고,
// 키보드·화면 읽기는 손잡이 버튼(aria-expanded)으로 바꿔요.
export type Counts = { feeds: number; chats: number; people: number | null };

// 열린 둥지에 들어왔을 때 사람 수가 1부터 지금 수까지 빠르게 올라가요(12/10 동동 요청, 시간은 가안).
// 도착하는 수는 전과 같은 값(Presence + 최근 활동한 가상 이용자, SQL이 센 값)이고, 올라가는 동안의 수는 움직임일 뿐이에요.
// 화면 읽기 프로그램에는 처음부터 실제 수만 읽혀요. 움직임을 줄인 기기에서는 바로 실제 수를 보여요.
const ROLL_MS = 900;

function useRollIn(value: number, on: boolean): number {
  const [shown, setShown] = useState<number | null>(on ? 1 : null);
  // 처음에는 나만 세어져 1이었다가 가상 이용자 수가 조금 뒤에 와요. 수가 1을 넘는 첫 순간에 한 번만 올려요.
  const [go, setGo] = useState(false);
  if (on && !go && value > 1) setGo(true);
  const target = useRef(value);
  useEffect(() => {
    target.current = value;
  }, [value]);
  useEffect(() => {
    if (!go) return;
    let raf = 0;
    const t0 = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = (now: number) => {
      const p = still ? 1 : Math.min(1, (now - t0) / ROLL_MS);
      if (p >= 1) {
        setShown(null);
        return;
      }
      const eased = 1 - (1 - p) ** 3;
      setShown(Math.max(1, Math.round(1 + (target.current - 1) * eased)));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [go]);
  return shown ?? value;
}

function Count({
  icon,
  label,
  value,
  rollIn = false,
}: {
  icon: string;
  label: string;
  value: number;
  rollIn?: boolean;
}) {
  const text = value.toLocaleString("ko-KR");
  const shown = useRollIn(value, rollIn).toLocaleString("ko-KR");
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
        {shown}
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
                rollIn={open}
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

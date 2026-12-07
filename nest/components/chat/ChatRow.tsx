"use client";
/* eslint-disable @next/next/no-img-element */

import { memo, useEffect, useRef, type KeyboardEvent } from "react";
import type { ChatLine } from "@/lib/chat-types";
import { birdAvatar, chatTime } from "@/lib/room";

// 채팅 한 줄(피그마 06 '채팅 줄 · 가린 채팅 · 가린 내 채팅'). 값이 같으면 다시 그리지 않아요(memo).

export type RowActions = {
  reason: (line: ChatLine) => void;
  openMenu: (line: ChatLine, row: HTMLElement, byKeyboard: boolean) => void;
  feed: () => void;
  report: () => void;
};

const LONG_PRESS_MS = 500;
const MOVE_CANCEL = 10;

type Props = {
  line: ChatLine;
  open: boolean;
  mine: boolean;
  feeds: number;
  badge: boolean;
  menu: null | { up: boolean; byKeyboard: boolean };
  busy: "feed" | "report" | null;
  reason: string | null | undefined; // undefined: 닫힘, null: 불러오는 중
  actions: RowActions;
};

function Time({ iso }: { iso: string }) {
  return (
    <span className="ml-[8px] align-baseline text-[12px] leading-[22px] whitespace-nowrap text-[#999]">
      {chatTime(iso)}
    </span>
  );
}

function ReasonButton({
  opened,
  onClick,
}: {
  opened: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-expanded={opened}
      className="text-[12px] text-[#6e5cff]"
    >
      {opened ? "닫기" : "이유 보기"}
    </button>
  );
}

function ReasonText({ text }: { text: string | null }) {
  return (
    <span
      role="status"
      className="mt-0.5 block text-[12px] leading-[18px] text-[#666]"
    >
      {text ?? "불러오는 중…"}
    </span>
  );
}

function HiddenAvatar() {
  return (
    <img
      src="/figma/06/avatar-hidden.svg"
      alt=""
      draggable={false}
      className="size-[30px] shrink-0"
    />
  );
}

function RowView({
  line,
  open,
  mine,
  feeds,
  badge,
  menu,
  busy,
  reason,
  actions,
}: Props) {
  const rowRef = useRef<HTMLDivElement>(null);
  const press = useRef<{
    timer: ReturnType<typeof setTimeout>;
    x: number;
    y: number;
  } | null>(null);
  const firstItem = useRef<HTMLButtonElement>(null);

  // 키보드로 연 메뉴는 첫 버튼에 초점을 둬요.
  const byKeyboard = menu?.byKeyboard ?? false;
  useEffect(() => {
    if (menu && byKeyboard) firstItem.current?.focus();
  }, [menu, byKeyboard]);

  useEffect(
    () => () => {
      if (press.current) clearTimeout(press.current.timer);
    },
    [],
  );

  if (line.state === "hidden") {
    return (
      <div className="flex gap-[8px] px-[16px] py-[5px]">
        <HiddenAvatar />
        <span className="w-[94px] shrink-0 pt-[5px] text-[14px] leading-[20px] text-[#999]">
          {mine ? "내 채팅" : "가린 이용자"}
        </span>
        <p className="min-w-0 flex-1 py-[6px] text-[12px] leading-[22px] text-[#999]">
          {mine ? (
            "키무새가 가렸어요 · 나에게만 보여요"
          ) : (
            <>
              키무새가 가린 채팅이에요 ·{" "}
              <ReasonButton
                opened={reason !== undefined}
                onClick={() => actions.reason(line)}
              />
            </>
          )}
          <Time iso={line.createdAt} />
          {!mine && reason !== undefined && <ReasonText text={reason} />}
        </p>
      </div>
    );
  }

  const canPress = open && !mine;
  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  const openMenu = (byKey: boolean) => {
    if (rowRef.current) actions.openMenu(line, rowRef.current, byKey);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === "ContextMenu") {
      e.preventDefault();
      openMenu(true);
    }
  };

  return (
    <div
      ref={rowRef}
      tabIndex={canPress ? 0 : undefined}
      aria-haspopup={canPress ? "menu" : undefined}
      aria-expanded={canPress ? Boolean(menu) : undefined}
      onPointerDown={
        canPress
          ? (e) => {
              cancel();
              const { clientX: x, clientY: y } = e;
              press.current = {
                x,
                y,
                timer: setTimeout(() => {
                  press.current = null;
                  openMenu(false);
                }, LONG_PRESS_MS),
              };
            }
          : undefined
      }
      onPointerMove={
        canPress
          ? (e) => {
              const p = press.current;
              if (
                p &&
                Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_CANCEL
              )
                cancel();
            }
          : undefined
      }
      onPointerUp={canPress ? cancel : undefined}
      onPointerLeave={canPress ? cancel : undefined}
      onPointerCancel={canPress ? cancel : undefined}
      onContextMenu={
        canPress
          ? (e) => {
              e.preventDefault();
              cancel();
              openMenu(false);
            }
          : undefined
      }
      onKeyDown={canPress ? onKeyDown : undefined}
      style={canPress ? { WebkitTouchCallout: "none" } : undefined}
      className={`relative flex gap-[8px] px-[16px] py-[5px] outline-none focus-visible:bg-[#f5f3ff] ${canPress ? "select-none" : ""} ${menu ? "z-10 bg-[#fff8e6]" : ""}`}
    >
      <span className="relative size-[30px] shrink-0">
        <img
          src={birdAvatar(line.nickname ?? "")}
          alt=""
          draggable={false}
          className="size-[30px] rounded-full object-cover"
        />
        {badge && (
          <img
            src="/figma/06/badge-moi.svg"
            alt="모이 배지"
            title="모이를 많이 받은 이용자(가안)"
            draggable={false}
            className="absolute top-[20px] left-[20px] size-[12px]"
          />
        )}
      </span>
      <span className="w-[94px] shrink-0 truncate pt-[5px] text-[14px] leading-[20px] text-[#666]">
        {line.nickname}
      </span>
      <p
        className="min-w-0 flex-1 py-[6px] text-[16px] leading-[22px] break-words whitespace-pre-line text-[#222]"
        style={feeds > 0 ? { paddingRight: feeds > 99 ? 50 : 42 } : undefined}
      >
        {line.shownBody}
        {line.state === "partly_masked" && (
          <span className="text-[12px] text-[#999]">
            {" "}
            ·{" "}
            <ReasonButton
              opened={reason !== undefined}
              onClick={() => actions.reason(line)}
            />
          </span>
        )}
        <Time iso={line.createdAt} />
        {reason !== undefined && <ReasonText text={reason} />}
      </p>
      {feeds > 0 && (
        <span
          aria-label={`모이 ${feeds.toLocaleString("ko-KR")}`}
          className="absolute top-1/2 right-[16px] flex -translate-y-1/2 items-center gap-[3px] rounded-[9px] bg-[#fff6e5] py-px pr-[6px] pl-[5px]"
        >
          <img
            src="/figma/06/icon-moi-12.svg"
            alt=""
            draggable={false}
            className="size-[12px]"
          />
          <span className="text-[12px] leading-[16px] font-medium text-[#b9801a]">
            {feeds.toLocaleString("ko-KR")}
          </span>
        </span>
      )}
      {menu && (
        <span
          role="menu"
          aria-label="채팅 메뉴"
          data-chat-menu
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute right-[10px] z-20 flex items-center gap-[10px] rounded-[18px] bg-[#222] py-[8px] pr-[14px] pl-[12px] text-[14px] leading-[18px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.2)] ${menu.up ? "bottom-full -mb-[8px]" : "top-full -mt-[8px]"}`}
        >
          <button
            ref={firstItem}
            type="button"
            role="menuitem"
            onClick={(e) => {
              e.stopPropagation();
              actions.feed();
            }}
            disabled={busy !== null}
            className="flex items-center gap-[10px] font-medium text-white disabled:text-[#777]"
          >
            <img
              src="/figma/06/icon-moi.svg"
              alt=""
              draggable={false}
              className="size-[16px] shrink-0"
            />
            {busy === "feed" ? "주는 중…" : "모이 주기"}
          </button>
          <i className="h-[12px] w-px bg-[#555]" aria-hidden />
          <button
            type="button"
            role="menuitem"
            onClick={(e) => {
              e.stopPropagation();
              actions.report();
            }}
            disabled={busy !== null}
            className="text-[#ddd] disabled:text-[#777]"
          >
            {busy === "report" ? "신고 중…" : "신고"}
          </button>
        </span>
      )}
    </div>
  );
}

export const ChatRow = memo(RowView);

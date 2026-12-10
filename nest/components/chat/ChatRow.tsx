"use client";
/* eslint-disable @next/next/no-img-element */

import { memo, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ChatLine } from "@/lib/chat-types";
import { chatTime } from "@/lib/room";
import { Avatar } from "./Avatar";

// 채팅 한 줄(피그마 06 '채팅 줄 · 가린 채팅 · 가린 내 채팅'). 값이 같으면 다시 그리지 않아요(memo).

export type RowActions = {
  reason: (line: ChatLine) => void;
  openMenu: (line: ChatLine, row: HTMLElement, byKeyboard: boolean) => void;
  feed: (line?: ChatLine) => void; // 줄 끝 모이 아이콘은 그 줄을 넘겨요
  unfeed: (line?: ChatLine) => void; // 내가 준 모이 취소
  report: () => void;
  edit: () => void; // 내 채팅 고치기(입력창으로)
  remove: () => void; // 내 채팅 지우기
  closeMenu: () => void; // 메뉴 닫기
};

const LONG_PRESS_MS = 500;
const MOVE_CANCEL = 10;

type Props = {
  line: ChatLine;
  open: boolean;
  mine: boolean;
  feeds: number;
  badge: boolean;
  fed: boolean; // 내가 이 글에 모이를 줬는지
  menu: null | { up: boolean; byKeyboard: boolean };
  busy: "feed" | "unfeed" | "report" | "delete" | null;
  reason: string | null | undefined; // undefined: 닫힘, null: 불러오는 중
  actions: RowActions;
};

function Time({ iso, edited }: { iso: string; edited?: boolean }) {
  return (
    <span className="ml-[8px] align-baseline text-[12px] leading-[22px] whitespace-nowrap text-[#999]">
      {edited && "(수정됨) "}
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
  fed,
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
  // 지우기는 한 번 더 눌러야 해요(메뉴가 닫히면 처음으로). '삭제'를 한 번 누르면 메뉴가 '삭제 | 취소'로 바뀌어,
  // 왼쪽 분홍 '삭제'가 실제로 지우고 오른쪽 '취소'는 메뉴를 닫아요(12/7 석이 요청).
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuOpen = Boolean(menu);
  const [wasOpen, setWasOpen] = useState(menuOpen);
  if (wasOpen !== menuOpen) {
    setWasOpen(menuOpen);
    if (!menuOpen) setConfirmDelete(false);
  }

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

  // 지운 채팅(12/7 석이 요청): 자리와 닉네임은 남기고 글 대신 '삭제된 채팅입니다'.
  if (line.deleted) {
    return (
      <div className="flex gap-[8px] px-[16px] py-[5px]">
        <Avatar
          nickname={line.nickname ?? ""}
          className="size-[30px] shrink-0 rounded-full object-cover opacity-40"
        />
        <span className="w-[94px] shrink-0 truncate pt-[5px] text-[14px] leading-[20px] text-[#aaa]">
          {line.nickname}
        </span>
        <p className="min-w-0 flex-1 py-[6px] text-[14px] leading-[22px] text-[#999]">
          삭제된 채팅입니다
          <Time iso={line.createdAt} />
        </p>
      </div>
    );
  }

  // 남의 채팅은 줄 끝 회색 모이 아이콘을 바로 누르고(준 글은 노란 아이콘, 다시 누르면 취소), 길게 누르면 빨간 '신고'예요.
  // 12/10 낮 동동 요청으로 넣었다가 같은 날 석이 요청으로 길게 눌러 '모이 주기 | 신고'로 되돌렸고,
  // 12/10 오후 동동이 석이와 이야기한 뒤 다시 넣었어요. 내 채팅은 고치기 · 지우기 메뉴예요(12/7).
  const canPress = open;
  const canFeed = open && !mine;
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
        <Avatar
          nickname={line.nickname ?? ""}
          className="size-[30px] rounded-full object-cover"
        />
        {badge && (
          <img
            src="/figma/06/badge-moi.svg"
            alt="모이 배지"
            title="모이를 많이 받은 이용자"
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
        style={
          feeds > 0
            ? { paddingRight: feeds > 99 ? 50 : 42 }
            : canFeed
              ? { paddingRight: 30 }
              : undefined
        }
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
        <Time iso={line.createdAt} edited={Boolean(line.editedAt)} />
        {reason !== undefined && <ReasonText text={reason} />}
      </p>
      {canFeed ? (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (fed) actions.unfeed(line);
            else actions.feed(line);
          }}
          aria-pressed={fed}
          aria-label={
            fed
              ? `모이 취소, 모이 ${feeds.toLocaleString("ko-KR")}`
              : `모이 주기, 모이 ${feeds.toLocaleString("ko-KR")}`
          }
          className={`absolute top-1/2 right-[10px] flex h-[32px] min-w-[32px] -translate-y-1/2 items-center justify-center`}
        >
          <span
            className={`flex items-center gap-[3px] rounded-[9px] py-px ${feeds > 0 ? "pr-[6px] pl-[5px]" : "px-[5px]"} ${fed ? "bg-[#fff6e5]" : "bg-[#f3f3f5]"}`}
          >
            <img
              src="/figma/06/icon-moi-12.svg"
              alt=""
              draggable={false}
              className={`size-[12px] ${fed ? "" : "opacity-50 grayscale"}`}
            />
            {feeds > 0 && (
              <span
                className={`text-[12px] leading-[16px] font-medium ${fed ? "text-[#b9801a]" : "text-[#999]"}`}
              >
                {feeds.toLocaleString("ko-KR")}
              </span>
            )}
          </span>
        </button>
      ) : feeds > 0 ? (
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
      ) : null}
      {menu && (
        <span
          role="menu"
          aria-label={mine ? "내 채팅 메뉴" : "채팅 메뉴"}
          data-chat-menu
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute right-[12px] z-20 flex items-center rounded-[14px] border border-[#e6e0fa] bg-white p-[4px] text-[14px] leading-[18px] tracking-[-0.02em] shadow-[0px_6px_18px_0px_rgba(106,66,222,0.18)] ${menu.up ? "bottom-full -mb-[6px]" : "top-full -mt-[6px]"}`}
        >
          {mine ? (
            <>
              {confirmDelete ? (
                <>
                  {/* 삭제 확인(12/7 석이 요청): 왼쪽 '삭제'가 실제로 지우고, 오른쪽 '취소'는 메뉴를 닫아요. */}
                  <button
                    ref={firstItem}
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      actions.remove();
                    }}
                    disabled={busy !== null}
                    aria-label="삭제 확인"
                    className="flex h-[34px] items-center rounded-[10px] px-[12px] font-bold text-[#e22d72] active:bg-[#fff1f3] disabled:text-[#bbb]"
                  >
                    {busy === "delete" ? "지우는 중…" : "삭제"}
                  </button>
                  <i
                    className="mx-[2px] h-[14px] w-px bg-[#ececf2]"
                    aria-hidden
                  />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      actions.closeMenu();
                    }}
                    disabled={busy !== null}
                    className="flex h-[34px] items-center rounded-[10px] px-[12px] font-medium text-[#888] active:bg-[#f7f7fa] disabled:text-[#bbb]"
                  >
                    취소
                  </button>
                </>
              ) : (
                <>
                  {line.state === "shown" && (
                    <>
                      <button
                        ref={firstItem}
                        type="button"
                        role="menuitem"
                        onClick={(e) => {
                          e.stopPropagation();
                          actions.edit();
                        }}
                        disabled={busy !== null}
                        className="flex h-[34px] items-center rounded-[10px] px-[12px] font-bold text-[#6a42de] active:bg-[#f4f1ff] disabled:text-[#bbb]"
                      >
                        수정
                      </button>
                      <i
                        className="mx-[2px] h-[14px] w-px bg-[#ececf2]"
                        aria-hidden
                      />
                    </>
                  )}
                  <button
                    ref={line.state === "shown" ? undefined : firstItem}
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDelete(true);
                    }}
                    disabled={busy !== null}
                    className="flex h-[34px] items-center rounded-[10px] px-[12px] font-medium text-[#888] active:bg-[#fff1f3] disabled:text-[#bbb]"
                  >
                    삭제
                  </button>
                </>
              )}
            </>
          ) : (
            <button
              ref={firstItem}
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                actions.report();
              }}
              disabled={busy !== null}
              className="flex h-[34px] items-center rounded-[10px] px-[14px] font-bold text-[#e5352b] active:bg-[#fff1f0] disabled:text-[#bbb]"
            >
              {busy === "report" ? "신고 중…" : "신고"}
            </button>
          )}
        </span>
      )}
    </div>
  );
}

export const ChatRow = memo(RowView);
